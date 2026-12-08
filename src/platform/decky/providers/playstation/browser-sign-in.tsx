import { routerHook } from "@decky/api";
import { DialogButton, Focusable, Navigation, QuickAccessTab } from "@decky/ui";
import { useEffect, useRef, useState } from "react";
import { beginDeckyCompactPopup } from "../../decky-compact-popup-state";
import { DeckyFullScreenTerminalBackBridge } from "../../decky-full-screen-terminal-back";
import { DECKY_COMPACT_ORIGIN_QAM_REOPEN_DELAY_MS } from "../../decky-full-screen-terminal-return";
import { createDeckyRouteRegistration } from "../../decky-route-registration";
import { nativeSteamText as t } from "../../native-localization";
import { steamTheme } from "../../steam-theme";
import { beginPsnBrowserSignIn, cancelPsnBrowserSignIn, finishPsnBrowserSignIn, type PsnBrowserSession, type PsnStatus } from "./library";

const callbackProtocol = "com.scee.psxandroid.scecompcall";
const browserLoginTimeout = 10 * 60_000;
const pageLoadTimeout = 20_000;
const routeMountTimeout = 5_000;
const signInRoute = "/achievement-companion/playstation/sign-in";

type SignInStatus = PsnStatus | "cancelled";
type SignInRouteExit = "back" | "unmounted" | "dismount";
interface SignInAttempt {
  readonly session: PsnBrowserSession;
  readonly onCode: (code: string) => void;
  readonly onFailure: () => void;
  readonly onCancel: () => void;
  readonly onMount: () => () => void;
  readonly finish: (status: SignInStatus, exit: SignInRouteExit, code?: string) => void;
}

let activeAttempt: SignInAttempt | undefined;
let starting = false;
let cancelPendingQamReturn: (() => void) | undefined;

type SteamBrowserWindow = Window & { SteamClient?: typeof globalThis.SteamClient };
type BrowserViewApi = typeof globalThis.SteamClient.BrowserView;
type NativeBrowserView = ReturnType<BrowserViewApi["Create"]>;
type PopupManager = {
  GetPopupForWindow?: (owner: Window) => {
    RegisterChildBrowserView?: (browser: NativeBrowserView) => { Unregister(): void };
  } | undefined;
};

export function readPsnAuthorizationCallback(input: string, state: string): string | null | undefined {
  try {
    const url = new URL(input);
    if (url.protocol !== `${callbackProtocol}:` || url.host !== "redirect" || url.username || url.password
        || (url.pathname !== "" && url.pathname !== "/") || url.hash) return undefined;
    const callbackStates = url.searchParams.getAll("state");
    const codes = url.searchParams.getAll("code");
    if (callbackStates.length !== 1 || callbackStates[0] !== state || url.searchParams.has("error")
        || codes.length !== 1 || !/^[A-Za-z0-9._~-]{1,512}$/u.test(codes[0] ?? "")) return null;
    return codes[0];
  } catch {
    return undefined;
  }
}

function PsnSignInView({ session, onCode, onFailure, onCancel }: {
  readonly session: PsnBrowserSession;
  readonly onCode: (code: string) => void;
  readonly onFailure: () => void;
  readonly onCancel: () => void;
}): JSX.Element {
  const host = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const element = host.current;
    // Decky runs in Steam's SharedJSContext. Anchor the child browser to the visible route's window.
    const owner = element?.ownerDocument.defaultView as SteamBrowserWindow | null | undefined;
    const parentBrowser = owner?.SteamClient?.Browser;
    const browserView = globalThis.SteamClient?.BrowserView;
    if (!element || !owner || !browserView || !parentBrowser?.GetBrowserID) { onFailure(); return; }
    let disposed = false;
    let disposeBrowser = () => {};
    let observer: ResizeObserver | undefined;
    let resize: (() => void) | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const loadTimer = setTimeout(onFailure, pageLoadTimeout);
    const syncAfterRouteAnimation = ({ target }: Event): void => {
      if ((target as Node | null)?.contains?.(element)) resize?.();
    };

    const openBrowser = async () => {
      const parentPopupBrowserID = await parentBrowser.GetBrowserID();
      if (disposed) return;
      if (!Number.isInteger(parentPopupBrowserID) || parentPopupBrowserID <= 0) throw new Error("Steam window unavailable");
      const browser = browserView.Create({ parentPopupBrowserID, bOnlyAllowTrustedPopups: true });
      const popupManager = (globalThis as { g_PopupManager?: PopupManager }).g_PopupManager;
      const parentPopup = popupManager?.GetPopupForWindow?.(owner);
      let registration: { Unregister(): void } | undefined;
      const handleCallback = (url: string): boolean => {
        const code = readPsnAuthorizationCallback(url, session.state);
        if (code === undefined) return false;
        if (code === null) onFailure();
        else onCode(code);
        return true;
      };
      const handleLoadError = (error: number, url: string): void => {
        if (!handleCallback(url) && error !== -3) onFailure();
      };
      const handleLoaded = (url: string): void => {
        if (handleCallback(url) || !url.startsWith("https://")) return;
        clearTimeout(loadTimer);
        resize?.();
        setLoading(false);
      };
      disposeBrowser = () => {
        try {
          browser.SetVisible(false);
          registration?.Unregister();
          browser.off("blocked-request", handleCallback);
          browser.off("start-request", handleCallback);
          browser.off("load-error", handleLoadError);
          browser.off("finished-request", handleLoaded);
          browser.off("before-close", onCancel);
        } finally {
          browserView.Destroy(browser);
        }
      };
      browser.SetVisible(false);
      registration = parentPopup?.RegisterChildBrowserView?.(browser);
      browser.SetBlockedProtocols(callbackProtocol);
      browser.on("blocked-request", handleCallback);
      browser.on("start-request", handleCallback);
      browser.on("load-error", handleLoadError);
      browser.on("finished-request", handleLoaded);
      browser.on("before-close", onCancel);
      resize = () => {
        const bounds = element.getBoundingClientRect();
        browser.SetBounds(Math.round(bounds.x), Math.round(bounds.y), Math.round(bounds.width), Math.round(bounds.height));
      };
      observer = new ResizeObserver(resize);
      observer.observe(element);
      owner.addEventListener("resize", resize);
      owner.addEventListener("transitionend", syncAfterRouteAnimation, true);
      owner.addEventListener("animationend", syncAfterRouteAnimation, true);
      resize();
      browser.LoadURL(session.authorizationUrl);
      browser.SetWindowStackingOrder(1);
      browser.SetVisible(true);
      browser.EnableSteamInput();
      browser.SetFocus(true);
      timeout = setTimeout(onFailure, browserLoginTimeout);
    };
    void openBrowser().catch(() => { if (!disposed) onFailure(); });
    return () => {
      disposed = true;
      clearTimeout(loadTimer);
      clearTimeout(timeout);
      observer?.disconnect();
      if (resize) owner.removeEventListener("resize", resize);
      owner.removeEventListener("transitionend", syncAfterRouteAnimation, true);
      owner.removeEventListener("animationend", syncAfterRouteAnimation, true);
      try { disposeBrowser(); } catch { /* The browser may already have closed. */ }
    };
  }, [session, onCode, onFailure, onCancel]);

  return <div ref={host} data-ac-psn-browser="" aria-label={t("psnSignIn")} style={{
    flex: "1 1 0", minWidth: 0, minHeight: 0, display: "grid", placeItems: "center",
  }}>
    {loading && <span role="status">{t("psnChecking")}</span>}
  </div>;
}

function DeckyPlayStationSignInRoute(): JSX.Element {
  const [attempt] = useState(() => activeAttempt);
  const close = attempt?.onCancel ?? Navigation.NavigateBack;
  useEffect(() => attempt?.onMount(), [attempt]);
  return <Focusable
    data-ac-psn-sign-in-route=""
    flow-children="column"
    onCancel={close}
    style={{
      position: "fixed", inset: "var(--steam-top-bar-height, 40px) 0 var(--steam-footer-height, 32px)",
      display: "flex", flexDirection: "column", background: steamTheme.surface.page,
      color: steamTheme.color.textPrimary, minHeight: 0,
    }}
  >
    <DeckyFullScreenTerminalBackBridge onBack={close} />
    <header style={{
      display: "flex", alignItems: "center", justifyContent: "space-between", gap: steamTheme.space.md,
      flexShrink: 0, padding: "4px 16px", minHeight: 40,
    }}>
      <h1 style={{ margin: 0, fontSize: steamTheme.type.fullscreen.title }}>{t("psnSignIn")}</h1>
      <DialogButton onClick={close} style={{ width: "auto", minWidth: 100 }}>{t("close")}</DialogButton>
    </header>
    {attempt && <PsnSignInView session={attempt.session} onCode={attempt.onCode}
      onFailure={attempt.onFailure} onCancel={attempt.onCancel} />}
  </Focusable>;
}

const routeRegistration = createDeckyRouteRegistration(routerHook, [
  { path: signInRoute, component: DeckyPlayStationSignInRoute },
]);

export function registerDeckyPsnSignInRoute(): () => void {
  routeRegistration.register();
  return () => {
    activeAttempt?.finish("cancelled", "dismount");
    cancelPendingQamReturn?.();
    routeRegistration.unregister();
  };
}

export async function signInToPlayStation(
  viewer: string, isCurrent: () => boolean, restoreFocus?: () => void, onBrowserOpening?: () => void,
): Promise<SignInStatus> {
  if (!globalThis.SteamClient?.BrowserView || !routeRegistration.isRegistered()) return "unavailable";
  if (starting || activeAttempt || cancelPendingQamReturn) return "cancelled";
  starting = true;
  let session: PsnBrowserSession | undefined;
  try {
    session = await beginPsnBrowserSignIn(viewer);
  } finally {
    starting = false;
  }
  if (!session) return "unavailable";
  if (!isCurrent() || !routeRegistration.isRegistered()) {
    void cancelPsnBrowserSignIn(viewer, session.state);
    return "cancelled";
  }

  return new Promise(resolve => {
    // Keep the expanded PlayStation card and its pending action mounted while QAM is hidden.
    const releaseQam = beginDeckyCompactPopup();
    let settled = false;
    let mountTimer: ReturnType<typeof setTimeout>;
    const finish = (status: SignInStatus, exit: SignInRouteExit, code?: string): void => {
      if (settled) return;
      settled = true;
      activeAttempt = undefined;
      clearTimeout(mountTimer);
      if (exit === "dismount") {
        releaseQam();
      } else {
        if (exit === "back") Navigation.NavigateBack();
        const timer = setTimeout(() => {
          cancelPendingQamReturn = undefined;
          try {
            Navigation.OpenQuickAccessMenu(QuickAccessTab.Decky);
            if (isCurrent()) restoreFocus?.();
          } finally {
            releaseQam();
          }
        }, DECKY_COMPACT_ORIGIN_QAM_REOPEN_DELAY_MS);
        cancelPendingQamReturn = () => {
          clearTimeout(timer);
          cancelPendingQamReturn = undefined;
          releaseQam();
        };
      }
      if (code && isCurrent()) void finishPsnBrowserSignIn(viewer, session.state, code).then(resolve, () => resolve("unavailable"));
      else {
        void cancelPsnBrowserSignIn(viewer, session.state);
        resolve(code ? "cancelled" : status);
      }
    };
    activeAttempt = {
      session, finish,
      onCode: code => finish("ok", "back", code),
      onFailure: () => finish("unavailable", "back"),
      onCancel: () => finish("cancelled", "back"),
      onMount: () => {
        clearTimeout(mountTimer);
        return () => finish("cancelled", "unmounted");
      },
    };
    mountTimer = setTimeout(() => finish("unavailable", "unmounted"), routeMountTimeout);
    try {
      onBrowserOpening?.();
      Navigation.Navigate(signInRoute);
      Navigation.CloseSideMenus();
    } catch {
      finish("unavailable", "unmounted");
    }
  });
}
