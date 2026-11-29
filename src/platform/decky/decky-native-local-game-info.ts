import { callDeckyBackendMethod } from "./decky-backend-bridge";

// Keep the console metadata integration wired while its library tab is hidden.
export const SHOW_NATIVE_LOCAL_GAME_INFO = false;

const systems = {
  rpcs3: { label: "PlayStation 3", method: "get_rpcs3_shortcut_game_info", titleId: /^[A-Z]{4}[0-9]{5}$/u },
  shadps4: { label: "PlayStation 4", method: "get_shadps4_shortcut_game_info", titleId: /^CUSA[0-9]{5}$/u },
  xenia: { label: "Xbox 360", method: "get_xenia_shortcut_game_info", titleId: /^[0-9A-F]{8}$/u },
} as const;

export type NativeLocalGameInfoProvider = keyof typeof systems;

interface GameInfoScope {
  readonly appId: number;
  readonly identity: string;
  readonly viewer: string;
  readonly provider: NativeLocalGameInfoProvider;
  readonly isCurrent: () => boolean;
}

interface ConsoleGameInfo {
  readonly platform: string;
  readonly title: string | undefined;
  readonly titleId: string;
  readonly version: string | undefined;
  readonly media: string | undefined;
  readonly artwork: string | undefined;
  readonly artworkType: "icon" | "background";
}

const pngPrefix = "data:image/png;base64,";
const maxPngLength = Math.ceil(512 * 1024 / 3) * 4;

function displayText(value: unknown, limit: number): string | undefined {
  if (typeof value !== "string" || value.length > limit * 2 || [...value].length > limit) return undefined;
  return value.trim() || undefined;
}

async function readGameInfo(scope: GameInfoScope): Promise<ConsoleGameInfo | undefined> {
  const system = systems[scope.provider];
  const response = await callDeckyBackendMethod<unknown>(system.method, {
    appid: String(scope.appId), steamId64: scope.viewer,
  });
  if (typeof response !== "object" || response === null) return undefined;
  const { status, appId, titleId, title, version, media, artwork, artworkType } = response as Record<string, unknown>;
  if (status !== "ready" || appId !== scope.appId || typeof titleId !== "string" || !system.titleId.test(titleId)) {
    return undefined;
  }
  const art = typeof artwork === "string" && artwork.length <= pngPrefix.length + maxPngLength
    && artwork.startsWith(pngPrefix) && (artwork.length - pngPrefix.length) % 4 === 0
    && /^iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/u.test(artwork.slice(pngPrefix.length)) ? artwork : undefined;
  return {
    platform: system.label, titleId, title: displayText(title, 256),
    version: displayText(version, 32), media: displayText(media, 64),
    artwork: art, artworkType: artworkType === "background" ? "background" : "icon",
  };
}

function renderConsoleGameInfo(document: Document, info: ConsoleGameInfo): HTMLElement {
  const section = document.createElement("section");
  section.dataset["achievementCompanionConsoleGameInfo"] = "true";
  section.setAttribute("aria-label", "Console Game Details");
  section.style.cssText = "padding:16px 20px;margin-bottom:16px;background:rgba(0,0,0,.18);border-radius:4px;min-width:0";

  const heading = document.createElement("h2");
  heading.style.cssText = "margin:0 0 12px;font-size:18px;font-weight:600";
  heading.textContent = "Console Game Details";
  section.append(heading);

  const body = document.createElement("div");
  body.style.cssText = "display:flex;align-items:flex-start;gap:16px";
  if (info.artwork !== undefined) {
    const image = document.createElement("img");
    image.src = info.artwork;
    image.alt = "";
    image.style.cssText = "flex-shrink:0;max-width:33%;object-fit:contain;border-radius:4px";
    image.style.width = info.artworkType === "background" ? "176px" : "88px";
    image.style.aspectRatio = info.artworkType === "background" ? "16 / 9" : "1";
    body.append(image);
  }
  const content = document.createElement("div");
  content.style.cssText = "flex:1;min-width:0";
  if (info.title !== undefined) {
    const title = document.createElement("h3");
    title.style.cssText = "margin:0 0 8px;font-size:16px;overflow-wrap:anywhere";
    title.textContent = info.title;
    content.append(title);
  }

  const facts = document.createElement("dl");
  facts.style.cssText = "display:grid;grid-template-columns:max-content minmax(0,1fr);gap:5px 16px;margin:0;font-size:14px";
  for (const [label, value] of [
    ["System", info.platform], ["Title ID", info.titleId], ["Game version", info.version], ["Format", info.media],
  ] as const) {
    if (value === undefined) continue;
    const term = document.createElement("dt");
    term.textContent = label;
    term.style.opacity = "0.75";
    const description = document.createElement("dd");
    description.textContent = value;
    description.style.cssText = "margin:0;overflow-wrap:anywhere";
    facts.append(term, description);
  }
  content.append(facts);
  body.append(content);
  section.append(body);
  return section;
}

/** This passive section shares the native Game Info tab without taking over Steam's content. */
export function createNativeLocalGameInfoSection() {
  type Visit = {
    readonly scope: GameInfoScope;
    container: HTMLElement | undefined;
    info?: ConsoleGameInfo;
    element?: HTMLElement;
  };
  let active: Visit | undefined;

  function clear() {
    const previous = active;
    active = undefined;
    previous?.element?.remove();
  }

  function render(visit: Visit) {
    const { info, container, element } = visit;
    if (container?.isConnected !== true) {
      element?.remove();
      delete visit.element;
      return;
    }
    if (info === undefined || element?.parentElement === container) return;
    element?.remove();
    visit.element = renderConsoleGameInfo(container.ownerDocument, info);
    container.prepend(visit.element);
  }

  function sync(scope: GameInfoScope, container: HTMLElement | undefined) {
    if (!scope.isCurrent()) { clear(); return; }
    if (active?.scope.appId === scope.appId && active.scope.viewer === scope.viewer
      && active.scope.identity === scope.identity && active.scope.provider === scope.provider
      && active.scope.isCurrent()) {
      active.container = container;
      render(active);
      return;
    }
    clear();
    const visit: Visit = { scope, container };
    active = visit;
    void readGameInfo(scope).then((info) => {
      if (active !== visit) return;
      if (!scope.isCurrent()) { clear(); return; }
      if (info !== undefined) {
        visit.info = info;
        render(visit);
      }
    }).catch(() => undefined);
  }

  return { sync, clear, hasActiveVisit: () => active !== undefined };
}
