import type { AppError } from "@core/errors";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { registerCompactGameDetailCancelCallback } from "./decky-full-screen-cancel-bridge";
import { DeckyQamBrowseButton, DeckyQamBrowseHeader, DeckyQamBrowseStyles } from "./decky-qam-browse-ui";
import { DeckyQamDesignIcon, type DeckyQamDesignIconName } from "./decky-qam-design-icon";
import { getDeckyQamProviderPalette } from "./decky-qam-provider-palette";
import { useDeckyResponsiveSurface } from "./decky-responsive-surface";
import { findDeckyScrollContainerAncestor } from "./decky-scroll-viewport";
import { useDeckySettings } from "./decky-settings";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { formatNativeSteamNumber, formatNativeSteamPercent, nativeSteamText as t, type NativeSteamMessage } from "./native-localization";

type StateKind = "empty" | "auth" | "error";
interface LoadingProgress {
  readonly count: number;
  readonly total: number;
}
interface StateAction {
  readonly label: string;
  readonly icon?: DeckyQamDesignIconName;
  readonly onSelect: (target: HTMLDivElement) => void;
}

const icons = { empty: "trophy", auth: "lock", error: "triangle-alert" } as const;

export function DeckyQamStateCard({ kind, title, description, detail, icon, action, focusAction = false, inline = false }: {
  readonly kind: StateKind;
  readonly title: string;
  readonly description?: string | undefined;
  readonly detail?: string | undefined;
  readonly icon?: DeckyQamDesignIconName;
  readonly action?: StateAction | undefined;
  readonly focusAction?: boolean;
  readonly inline?: boolean;
}): JSX.Element {
  const actionRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    if (focusAction && action !== undefined) return requestDeckySteamGamepadFocusAfterMount(actionRef.current);
  }, [focusAction, action?.label]);
  return <section data-ac-qam-state={kind} data-ac-qam-state-inline={inline || undefined}>
    <div data-ac-qam-state-copy role="status">
      <DeckyQamDesignIcon name={icon ?? icons[kind]} size={inline ? "sm" : "md"} />
      <div>
        <strong>{title}</strong>
        {description && <p>{description}</p>}
        {detail && <p data-ac-qam-state-detail>{detail}</p>}
      </div>
    </div>
    {action && <DeckyQamBrowseButton primary preferredFocus={focusAction}
      elementRef={node => { actionRef.current = node; }} onSelect={action.onSelect}>
      {action.icon && <DeckyQamDesignIcon name={action.icon} size="sm" />}{action.label}
    </DeckyQamBrowseButton>}
  </section>;
}

function LoadingProgressBar({ count, total }: LoadingProgress): JSX.Element | null {
  if (total <= 0) return null;
  return <div data-ac-qam-loading-progress>
    <div><span>{t("qamStateSyncProgress")}</span>
      <span>{formatNativeSteamNumber(count)} / {formatNativeSteamNumber(total)} · {formatNativeSteamPercent(count / total)}</span>
    </div>
    <progress aria-label={t("qamStateSyncProgress")} value={count} max={total} />
  </div>;
}

/** ACDS LoadingMark, centered below the QAM page heading inside Steam's pane. */
export function DeckyQamLoadingMark({ title, progress }: {
  readonly title: string;
  readonly progress?: LoadingProgress | undefined;
}): JSX.Element {
  const region = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = region.current;
    if (element === null) return;
    const pane = findDeckyScrollContainerAncestor(element);
    if (pane === null) return;
    const size = () => {
      if (pane.clientHeight === 0) return;
      const top = element.getBoundingClientRect().top - pane.getBoundingClientRect().top + pane.scrollTop;
      element.style.setProperty("--ac-qam-loading-height", `${Math.max(0, pane.clientHeight - top)}px`);
    };
    size();
    const owner = element.ownerDocument.defaultView as (Window & typeof globalThis) | null;
    const observer = owner?.ResizeObserver === undefined ? undefined : new owner.ResizeObserver(size);
    observer?.observe(pane);
    const header = element.parentElement?.querySelector("[data-ac-qam-browse-header]");
    if (header) observer?.observe(header);
    return () => observer?.disconnect();
  }, []);

  return <div ref={region} data-ac-qam-loading-region>
    <div data-ac-qam-loading-mark role="status">
      <div data-ac-qam-loading-emblem aria-hidden="true">
        <svg data-ac-qam-loading-ring viewBox="0 0 120 120" focusable="false">
          {[0, 1, 2, 3].map(arc => <circle key={arc} cx="60" cy="60" r="50" strokeDashoffset={-78.54 * arc} />)}
        </svg>
        <span data-ac-qam-loading-core><DeckyQamDesignIcon name={progress === undefined ? "trophy" : "refresh-cw"} size="lg" /></span>
      </div>
      <div data-ac-qam-loading-copy>
        <strong>{title}</strong>
        {progress !== undefined && <p>{t("qamStateSyncSteps", { count: progress.count, total: progress.total })}</p>}
      </div>
      {progress !== undefined && <LoadingProgressBar {...progress} />}
    </div>
  </div>;
}

export function DeckyQamInlineSync({ title, progress }: {
  readonly title: string;
  readonly progress?: LoadingProgress | undefined;
}): JSX.Element {
  return <div data-ac-qam-inline-sync role="status">
    <span>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="9" />
      </svg>
      {title}
    </span>
    {progress !== undefined && <LoadingProgressBar {...progress} />}
  </div>;
}

export function DeckyQamStateSkeleton({ label }: { readonly label: string }): JSX.Element {
  return <div data-ac-qam-state-skeleton role="status" aria-label={label} aria-busy="true">
    {Array.from({ length: 5 }, (_, index) => <div data-ac-qam-state-skeleton-row key={index} aria-hidden="true">
      <span /><span><i /><i /></span>
    </div>)}
  </div>;
}

export function DeckyQamListLoading({ label }: { readonly label: string }): JSX.Element {
  const [longWait, setLongWait] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLongWait(true), 5_000);
    return () => clearTimeout(timer);
  }, []);
  return longWait ? <DeckyQamLoadingMark title={label} /> : <DeckyQamStateSkeleton label={label} />;
}

export function DeckyQamFailureState({ provider, error, onRetry, onSignIn, onBack, cached = false, accountIssue, missing, inline, focusAction }: {
  readonly provider: string;
  readonly error?: AppError | undefined;
  readonly onRetry?: StateAction["onSelect"] | undefined;
  readonly onSignIn?: StateAction["onSelect"] | undefined;
  readonly onBack?: (() => void) | undefined;
  readonly cached?: boolean;
  readonly accountIssue?: "privacy" | "auth" | undefined;
  readonly missing?: string | undefined;
  readonly inline?: boolean;
  readonly focusAction?: boolean;
}): JSX.Element {
  const auth = error?.kind === "auth" || accountIssue === "auth";
  const privacy = accountIssue === "privacy";
  const title = auth ? t("qamStateSignIn") : missing ?? t("qamStateFailed", { provider });
  const description = auth ? t("qamStateSignInDetail", { provider })
    : privacy ? t("qamStatePrivacy")
      : error?.kind === "rate_limit" ? t("qamRateLimited")
        : missing !== undefined || error?.kind === "unsupported" ? undefined : t("qamStateCheckConnection");
  const detail = [
    cached ? t("qamStateCached") : undefined,
    error?.kind === "network" && error.statusCode !== undefined ? t("qamStateErrorCode", { code: error.statusCode }) : undefined,
  ].filter(Boolean).join(" · ");
  const action: StateAction | undefined = (auth || privacy) && onSignIn !== undefined
    ? { label: t(auth ? "qamStateSignInAgain" : "qamStatePrivacySettings"), icon: "user-round", onSelect: onSignIn }
    : onRetry !== undefined && error?.retryable !== false
      ? { label: t("qamGamesRetry"), icon: "refresh-cw", onSelect: onRetry }
      : onBack === undefined ? undefined : { label: t("qamGamesBack"), onSelect: onBack };
  return <DeckyQamStateCard kind={auth ? "auth" : "error"} title={title} description={description} detail={detail}
    action={action} inline={inline ?? cached} focusAction={focusAction ?? !cached} />;
}

/** Entry states for QAM only. Cached refresh states use the inline card instead. */
export function DeckyQamResourceScreen({ provider, eyebrow, title, loading, error, missing, skeleton = false, progress, onRetry, onSignIn, onBack, accountIssue }: {
  readonly provider: string;
  readonly eyebrow?: string;
  readonly title: string;
  readonly loading: NativeSteamMessage;
  readonly error?: AppError | undefined;
  readonly missing?: string | undefined;
  readonly skeleton?: boolean;
  readonly progress?: LoadingProgress | undefined;
  readonly accountIssue?: "privacy" | "auth" | undefined;
  readonly onRetry?: (() => void) | undefined;
  readonly onSignIn?: StateAction["onSelect"] | undefined;
  readonly onBack: () => void;
}): JSX.Element {
  const root = useRef<HTMLDivElement | null>(null);
  const responsiveRef = useDeckyResponsiveSurface("qam", root);
  const { theme } = useDeckySettings();
  useLayoutEffect(() => registerCompactGameDetailCancelCallback(root.current, onBack), [onBack]);

  return <div ref={responsiveRef} data-ac-qam-browse data-ac-qam-resource-screen
    style={getDeckyQamProviderPalette(theme === "ac-steam-decky" ? "ac-steam" : theme)}>
    <DeckyQamBrowseStyles />
    <DeckyQamBrowseHeader eyebrow={eyebrow ?? provider} title={title} />
    {error !== undefined || missing !== undefined || accountIssue !== undefined
      ? <DeckyQamFailureState provider={provider} error={error} missing={missing} accountIssue={accountIssue} onSignIn={onSignIn} onRetry={onRetry} onBack={onBack} />
      : skeleton ? <DeckyQamListLoading label={t(loading)} />
        : <DeckyQamLoadingMark title={progress === undefined ? t(loading) : t("qamStateSyncing", { provider })} progress={progress} />}
  </div>;
}
