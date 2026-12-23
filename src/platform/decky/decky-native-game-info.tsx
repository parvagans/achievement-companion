import { loadGameInfoPack, readPackCopy, type GameInfoPack } from "./decky-game-info-pack";
import { localizedGameCopy } from "./decky-game-info-copy";
import { DialogButton, Focusable, GamepadButton, Navigation, type GamepadEvent } from "@decky/ui";
import { useEffect, useRef, useState } from "react";
import { openNativeSteamAchievements, restoreNativeAchievementJumpReturn } from "./decky-native-achievement-jump";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { loadGameReference, type GameReference } from "./decky-game-info-reference";
import { readGameInfo, type ConsoleGameInfo, type GameInfoScope } from "./decky-native-local-game-info";
import { takeDeckySteamGamepadFocus } from "./decky-steam-gamepad-focus";
import { playDeckySteamNavigationSound } from "./decky-steam-navigation-sound";
import { gameInfoStep } from "./decky-game-info-navigation";
import { readPublicStoreText } from "./decky-public-store-text";
import { loadSteamStoreGameInfo } from "./decky-steam-store-artwork";
import { formatNativeSteamDate, formatNativeSteamNumber, nativeSteamText as t, readNativeSteamLocale, type NativeSteamMessage } from "./native-localization";
import { loadCatalogGameInfo, readBundledGameInfo, type GameFacts } from "./decky-game-info-catalog";

interface GameInfoSet {
  readonly title: string;
  readonly earned: number;
  readonly total: number;
  readonly target?: string | undefined;
}

export interface NativeGameInfoModel extends GameFacts {
  readonly appId: number;
  readonly title: string;
  readonly platform?: string | undefined;
  readonly platforms?: readonly string[] | undefined;
  readonly raId?: string | undefined;
  readonly provider: string;
  readonly cover?: string | undefined;
  readonly hero?: readonly string[] | undefined;
  readonly local?: GameInfoScope | undefined;
  readonly achievements?: string | undefined;
  readonly titleId?: string | undefined;
  readonly gamerscore?: { readonly earned: number; readonly total: number } | undefined;
  readonly since?: string | undefined;
  readonly sets?: readonly GameInfoSet[] | undefined;
  readonly steam?: boolean | undefined;
  readonly gogId?: string | undefined;
}

const gogRequests = new Map<string, Promise<GameFacts | undefined>>();

function loadGogStoreGameInfo(id: string): Promise<GameFacts | undefined> {
  if (!/^[1-9]\d{0,19}$/u.test(id)) return Promise.resolve(undefined);
  const cached = gogRequests.get(id);
  if (cached) return cached;
  const pending = callDeckyBackendMethod<Record<string, unknown>>("get_gog_public_game_info", { productId: id })
    .then(data => {
      if (String(data?.["id"]) !== id) return undefined;
      const description = data?.["description"] as { readonly lead?: unknown; readonly full?: unknown } | undefined;
      const release = data?.["release_date"];
      const slug = data?.["slug"];
      return { description: readPublicStoreText(description?.lead) ?? readPublicStoreText(description?.full),
        releaseDate: typeof release === "string" && /^\d{4}-\d{2}-\d{2}/u.test(release) ? release.slice(0, 10) : undefined,
        sourceUrl: typeof slug === "string" && /^[a-z0-9_]+$/u.test(slug) ? `https://www.gog.com/en/game/${slug}` : undefined };
    }).catch(() => undefined);
  if (gogRequests.size >= 24) gogRequests.delete(gogRequests.keys().next().value!);
  gogRequests.set(id, pending);
  void pending.then(info => { if (!info && gogRequests.get(id) === pending) gogRequests.delete(id); });
  return pending;
}

const css = `
.ac-game-info { container-type:inline-size; color:#eef4fa; padding: 8px 0 16px; }
.ac-game-info * { box-sizing:border-box; }
.ac-game-info .ac-info-read,.ac-game-info .ac-info-detail { outline:none; }
.ac-info-read.gpfocus .ac-info-prose, .ac-game-info .ac-info-detail.gpfocus {
  position:relative;
}
.ac-info-read.gpfocus .ac-info-prose::before, .ac-game-info .ac-info-detail.gpfocus::before {
  content:""; position:absolute; inset:12px auto 12px 3px; width:3px; border-radius:3px;
  background:var(--ac-info-accent,#83c9ed); pointer-events:none;
}
.ac-info-score-line { display:flex; align-items:center; justify-content:space-between; margin-top:10px; }
.ac-info-score-line .ac-info-score { min-height:44px; width:auto; padding:0 12px; }
.ac-info-score strong { font-variant-numeric:tabular-nums; }

.ac-info-hero { position:relative; isolation:isolate; display:flex; align-items:flex-end; overflow:hidden; min-height:144px;
  gap:15px; padding:16px; border:1px solid #c0dcf426; border-radius:9px; background:#182332; }
.ac-info-backdrop,.ac-info-hero:after { position:absolute; inset:0; width:100%; height:100%; pointer-events:none; z-index:-1; }
.ac-info-backdrop { object-fit:cover; object-position:85% 40%; }
.ac-info-hero:after { content:''; background:linear-gradient(90deg,#121b25 2%,#121b25dc 31%,#121b257c 59%,#121b2510 100%),linear-gradient(0deg,#0d141db0,transparent 58%); }
.ac-info-cover { width:73px; height:103px; object-fit:contain; flex:none; border-radius:5px; background:#182332; border:1px solid #ffffff42; }
.ac-info-platform { display:inline-block; margin-right:6px; padding:3px 7px; color:#dcecff; background:#aad0f026; border:1px solid #bbdfff27; border-radius:4px; font-size:13px; }
.ac-game-info h1 { font-size:clamp(23px,3.8cqi,43px); line-height:1.09; margin:4px 0 0; overflow-wrap:anywhere; }
.ac-game-info h1 span { display:block; font-size:.78em; margin-top:3px; }
.ac-game-info h2 { font-size:18px; margin:0; }
.ac-game-info p { color:#c7d4e4; margin:6px 0 0; font-size:14px; line-height:1.45; }
.ac-info-grid { display:grid; gap:9px; margin-top:9px; }
.ac-info-panel { min-width:0; padding:11px 14px; border:1px solid #c3ddff19; border-radius:8px; background:linear-gradient(130deg,#243243,#1a2532 72%); }
.ac-info-facts { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(99px,100%),1fr)); gap:8px 12px; margin:8px 0 0; }
.ac-info-facts div { min-width:0; border-top:1px solid #ffffff19; padding-top:5px; }
.ac-info-facts dt { color:#adbed1; font-size:13px; }
.ac-info-facts dd { font-size:14px; margin:3px 0 0; font-weight:650; overflow-wrap:anywhere; }
.ac-info-sets,.ac-info-copy { margin-top:9px; }
.ac-info-copy { display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; }
.ac-info-set { display:grid; width:100%; grid-template-columns:minmax(0,1fr) min(23%,200px) max-content; gap:12px; align-items:center; text-align:left; }
.ac-info-set meter { width:100%; height:9px; accent-color:#85d1f6; }
.ac-info-open,.ac-info-set { min-height:44px; }
.ac-info-prose section+section { margin-top:12px; padding-top:11px; border-top:1px solid #ffffff1a; }
.ac-info-prose .ac-info-credit { margin-top:12px; font-size:13px; color:#adbed1; }
.ac-info-actions { display:flex; flex-wrap:wrap; gap:8px; }
.ac-info-copy .ac-info-open { width:auto; min-width:0; flex:0 0 auto; }
.ac-info-sets h2 { margin-bottom:8px; }
.ac-info-sets button+button { margin-top:4px; }
@container(min-width: 740px) {
  .ac-info-grid { grid-template-columns:minmax(0,1.65fr) minmax(0,1fr); align-items:start; }
  .ac-info-grid > :only-child { grid-column:1 / -1; }
  .ac-info-facts { grid-template-columns:repeat(2,minmax(0,1fr)); }
}
@container(min-width: 1080px) {
  .ac-info-hero { min-height:207px; padding:22px; }
  .ac-info-cover { width:91px;height:128px; }
}`;

function displayDate(value: string): string {
  if (/^\d{4}-\d{2}$/u.test(value)) {
    const date = new Date(`${value}-01T00:00:00Z`);
    return Number.isFinite(date.getTime()) ? formatNativeSteamDate(date, { month: "long", year: "numeric", timeZone: "UTC" }) : value;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return value;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) ? formatNativeSteamDate(date, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : value;
}

function readingBounds(pane: HTMLElement) {
  const box = pane.getBoundingClientRect();
  const view = pane.ownerDocument.defaultView;
  const tab = pane.ownerDocument.getElementById(pane.getAttribute("aria-labelledby") ?? "");
  const top = Math.max(box.top, tab?.getBoundingClientRect().bottom ?? 0, 0) + 10;
  const bottom = Math.min(box.bottom, (view?.innerHeight ?? box.bottom) - 48) - 8;
  return { top, bottom };
}

function moveGameInfoFocus(event: GamepadEvent, direction: GamepadButton, target: HTMLElement | null): boolean {
  if (event.detail.button !== direction || !target || !takeDeckySteamGamepadFocus(target)) return false;
  const pane = target.closest<HTMLElement>('[role="tabpanel"]');
  if (pane && !target.matches(".ac-info-read")) {
    const { top, bottom } = readingBounds(pane);
    const actions = target.closest(".ac-info-actions")?.getBoundingClientRect();
    const rect = actions && actions.height <= bottom - top ? actions : target.getBoundingClientRect();
    if (rect.top < top || rect.height > bottom - top) pane.scrollTop += rect.top - top;
    else if (rect.bottom > bottom) pane.scrollTop += rect.bottom - bottom;
  }
  event.preventDefault();
  event.stopPropagation();
  if (!event.detail.is_repeat) playDeckySteamNavigationSound(target.ownerDocument);
  return true;
}

const gameInfoAction = "[data-ac-game-info-action]";

function firstSteamGameInfoControl(root: HTMLElement): HTMLElement | undefined {
  const pane = root.closest('[role="tabpanel"]');
  return [...pane?.querySelectorAll<HTMLElement>('.Focusable[tabindex="0"][role="link"], .Focusable[tabindex="0"][role="button"]') ?? []]
    .find(candidate => !root.contains(candidate) && (root.compareDocumentPosition(candidate) & Node.DOCUMENT_POSITION_FOLLOWING)
      && candidate.getClientRects().length > 0 && !candidate.matches('[disabled], [aria-disabled="true"]'));
}

function neighboringFooterRow(actions: readonly HTMLElement[], current: HTMLElement, down: boolean): HTMLElement | undefined {
  const bounds = current.getBoundingClientRect();
  const adjacent = actions.filter(action => {
    const top = action.getBoundingClientRect().top;
    return down ? top > bounds.top + 2 : top < bounds.top - 2;
  });
  if (adjacent.length === 0) return undefined;
  const rowTop = Math[down ? "min" : "max"](...adjacent.map(action => action.getBoundingClientRect().top));
  const center = bounds.left + bounds.width / 2;
  const distance = (action: HTMLElement) => {
    const rect = action.getBoundingClientRect();
    return Math.abs(rect.left + rect.width / 2 - center);
  };
  return adjacent.filter(action => Math.abs(action.getBoundingClientRect().top - rowTop) <= 2)
    .sort((left, right) => distance(left) - distance(right))[0];
}

function Action({ appId, id, children, target, row, onDirection }: { readonly appId: number; readonly id: string;
  readonly children: React.ReactNode; readonly target?: string | undefined; readonly row?: boolean | undefined;
  readonly onDirection: (event: GamepadEvent) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => restoreNativeAchievementJumpReturn(ref.current, appId, "game-info", id), [appId, id]);
  return <DialogButton ref={ref} data-ac-game-info-action={id} className={row ? "ac-info-set" : "ac-info-open"}
    onGamepadDirection={onDirection} onClick={() => {
    openNativeSteamAchievements({ appId, targetId: target, surface: "game-info", originKey: id, origin: ref.current });
  }}>{children}</DialogButton>;
}

function ImageChoices({ urls, className }: { readonly urls: readonly string[]; readonly className: string }) {
  const [index, setIndex] = useState(0);
  const src = urls[index];
  return src === undefined ? null : <img alt="" className={className} src={src} onError={() => setIndex(index + 1)} />;
}

export function NativeGameInfo({ model }: { readonly model: NativeGameInfoModel }) {
  const { appId, local, steam, gogId } = model;
  const [localInfo, setLocalInfo] = useState<ConsoleGameInfo>();
  const [storeInfo, setStoreInfo] = useState<GameFacts>();
  const [catalogFacts, setCatalogFacts] = useState<GameFacts>();
  const [reference, setReference] = useState<GameReference>();
  const locale = readNativeSteamLocale();
  const rootRef = useRef<HTMLElement>(null);
  const lastReader = useRef<HTMLElement>();
  const lastFooterAction = useRef<HTMLElement>();
  const content = useRef<HTMLDivElement>(null);
  const details = useRef<HTMLDivElement>(null);
  const rating = useRef<HTMLDivElement>(null);
  const localIdentity = local?.identity;
  const localViewer = local?.viewer;
  const localProvider = local?.provider;
  useEffect(() => {
    if (local === undefined) return;
    let active = true;
    void readGameInfo(local).then(info => { if (active && local.isCurrent()) setLocalInfo(info); }).catch(() => undefined);
    return () => { active = false; };
  }, [appId, localIdentity, localViewer, localProvider]);
  useEffect(() => {
    if (!steam && gogId === undefined) return;
    let active = true;
    const request = gogId === undefined ? loadSteamStoreGameInfo(appId, locale) : loadGogStoreGameInfo(gogId);
    void request.then(info => { if (active) setStoreInfo(info); });
    return () => { active = false; };
  }, [appId, steam, gogId, locale]);

  useEffect(() => {
    const root = rootRef.current;
    const pane = root?.closest('[role="tabpanel"]');
    if (!root || !pane) return;
    const returnFromSteam = (rawEvent: Event) => {
      const event = rawEvent as GamepadEvent;
      if (event.defaultPrevented || event.detail?.button !== GamepadButton.DIR_UP) return;
      const target = event.target as HTMLElement | null;
      const control = target?.closest<HTMLElement>('.Focusable[tabindex="0"][role="link"], .Focusable[tabindex="0"][role="button"]');
      if (!control || root.contains(control)) return;
      const first = firstSteamGameInfoControl(root);
      if (!first || (control !== first && control.parentElement !== first.parentElement)) return;
      const previous = lastFooterAction.current;
      moveGameInfoFocus(event, GamepadButton.DIR_UP, previous?.isConnected && root.contains(previous) ? previous
        : root.querySelector<HTMLElement>(".ac-info-actions " + gameInfoAction) ?? content.current);
    };
    const keepNativeControlVisible = (event: Event) => {
      const control = event.target as HTMLElement | null;
      if (!control || root.contains(control) || !control.matches(".Focusable")) return;
      const owner = control.ownerDocument.defaultView;
      if (owner && control.getBoundingClientRect().bottom > owner.innerHeight - 48) {
        control.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
      }
    };
    if (steam) pane.addEventListener("focusin", keepNativeControlVisible);
    pane.addEventListener("vgp_ondirection", returnFromSteam, true);
    return () => {
      pane.removeEventListener("focusin", keepNativeControlVisible);
      pane.removeEventListener("vgp_ondirection", returnFromSteam, true);
    };
  }, [appId, steam]);

  const title = localInfo?.title ?? model.title;
  const platform = localInfo?.platform ?? model.platform;
  const bundled = readBundledGameInfo(platform ?? model.platforms, title, model.title);
  useEffect(() => {
    let active = true;
    setCatalogFacts(undefined);
    const identity = steam ? { provider: "steam" as const, id: String(appId) }
      : model.raId ? { provider: "ra" as const, id: model.raId } : undefined;
    const platforms = platform ? [platform] : model.platforms ?? [];
    void loadCatalogGameInfo(platforms, [title, model.title], identity, locale).then(facts => {
      if (active) setCatalogFacts(facts);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [appId, platform, title, model.title, model.platforms?.join("|"), model.raId, steam, locale]);
  const wikidataId = catalogFacts?.wikidataId;
  const copy = localizedGameCopy(wikidataId, locale);
  const [pack, setPack] = useState<{ locale: typeof locale; data: GameInfoPack }>();
  const needsPack = !copy && !!(wikidataId || bundled);
  useEffect(() => {
    if (!needsPack) return;
    let active = true;
    void loadGameInfoPack(locale, wikidataId).then(data => {
      if (active) setPack({ locale, data });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [needsPack, locale, wikidataId]);
  const { local: translated, wiki, url: packUrl } = readPackCopy(pack?.locale === locale && !copy ? pack.data : undefined,
    wikidataId, bundled?.editionKey);
  const englishArticle = catalogFacts?.englishArticle;
  useEffect(() => {
    let active = true;
    setReference(undefined);
    if (wikidataId && !copy && (locale !== "en" || !bundled?.description || (!bundled.story && !bundled.gameplay)) && content.current) {
      void loadGameReference(content.current.ownerDocument, wikidataId, locale, englishArticle).then(result => {
        if (active) setReference(result);
      });
    }
    return () => { active = false; };
  }, [wikidataId, englishArticle, locale, bundled?.description, bundled?.story, bundled?.gameplay]);
  const localized = locale !== "en" && reference?.language === locale ? reference : undefined;
  const badges = [...new Set([model.provider, ...(platform ? [platform] : model.platforms ?? [])])];
  const facts: GameFacts = {
    description: copy?.description ?? localized?.description ?? (steam && locale !== "en" ? storeInfo?.description : undefined)
      ?? translated?.description ?? wiki?.description ?? model.description ?? bundled?.description ?? catalogFacts?.description ?? storeInfo?.description ?? reference?.description,
    story: copy?.story ?? localized?.story ?? translated?.story ?? wiki?.story ?? bundled?.story ?? catalogFacts?.story ?? reference?.story,
    gameplay: copy?.gameplay ?? localized?.gameplay ?? translated?.gameplay ?? wiki?.gameplay ?? bundled?.gameplay ?? reference?.gameplay,
    edition: translated?.edition ?? bundled?.edition,
    modes: catalogFacts?.modes,
    releaseDate: model.releaseDate ?? storeInfo?.releaseDate ?? bundled?.releaseDate ?? catalogFacts?.releaseDate,
    developer: model.developer ?? storeInfo?.developer ?? bundled?.developer ?? catalogFacts?.developer,
    publisher: model.publisher ?? storeInfo?.publisher ?? bundled?.publisher ?? catalogFacts?.publisher,
    genre: copy?.genre ?? storeInfo?.genre ?? (locale !== "en" ? catalogFacts?.genre : undefined) ?? translated?.genre ?? model.genre ?? bundled?.genre ?? catalogFacts?.genre,
    players: model.players ?? storeInfo?.players ?? bundled?.players ?? catalogFacts?.players,
    series: bundled?.series ?? catalogFacts?.series,
    sourceUrl: storeInfo?.sourceUrl ?? bundled?.sourceUrl ?? catalogFacts?.sourceUrl,
  };
  const cover = [...new Set([model.cover, localInfo?.artworkType === "icon" ? localInfo.artwork : undefined].filter((url): url is string => !!url))];
  const hero = [...new Set([...(model.hero ?? []), localInfo?.artworkType === "background" ? localInfo.artwork : undefined].filter((url): url is string => !!url))];
  const format = localInfo?.media?.toLowerCase();
  const media = format === "disc" ? t("gameInfoDisc") : format === "digital" ? t("gameInfoDigital")
    : format === "installed" ? t("gameInfoInstalled") : localInfo?.media;
  const titleId = localInfo?.titleId ?? model.titleId;
  const gamerscore = model.gamerscore;
  const score = gamerscore && gamerscore.total > 0
    ? `${formatNativeSteamNumber(gamerscore.earned)} / ${formatNativeSteamNumber(gamerscore.total)} G` : undefined;
  const rows: readonly [NativeSteamMessage, string | undefined][] = [
    ["released", facts.releaseDate && displayDate(facts.releaseDate)], ["developer", facts.developer],
    ["publisher", facts.publisher], ["genre", facts.genre], ["gameInfoEngine", catalogFacts?.engine], ["gameInfoPlayers", facts.players], ["gameInfoModes", facts.modes],
    ["achievementsSince", model.since && displayDate(model.since)], ["gameInfoVersion", localInfo?.version],
    ["gameInfoFormat", media], ["gameInfoTitleId", titleId], ["gameInfoSeries", facts.series],
  ];
  const visible = rows.filter((entry): entry is [NativeSteamMessage, string] => !!entry[1]);
  const sourceUrl = facts.sourceUrl;
  const metascore = storeInfo?.metascore;
  const igdbUrl = catalogFacts?.igdbUrl ?? `https://www.igdb.com/search?type=1&q=${encodeURIComponent(title)}`;
  const navigateReader = (event: GamepadEvent) => {
    const reader = content.current;
    const root = rootRef.current;
    const pane = reader?.closest<HTMLElement>('[role="tabpanel"]');
    if (!reader || !pane || !root || event.defaultPrevented) return;
    const { DIR_LEFT, DIR_RIGHT, DIR_UP, DIR_DOWN } = GamepadButton;
    const direction = event.detail.button;
    const source = event.target as HTMLElement;
    const side = details.current?.contains(source);
    if (direction === DIR_RIGHT || direction === DIR_LEFT) {
      if (direction === DIR_RIGHT && !side) {
        moveGameInfoFocus(event, direction, rating.current ?? details.current);
      } else if (direction === DIR_LEFT && side) {
        moveGameInfoFocus(event, direction, reader);
      }
    } else if (direction === DIR_DOWN || direction === DIR_UP) {
      const down = direction === DIR_DOWN;
      const { top, bottom } = readingBounds(pane);
      const region = side ? details.current ?? reader : reader;
      const rect = region.getBoundingClientRect();
      const sign = down ? 1 : -1;
      const remaining = down ? rect.bottom - bottom : side ? top - rect.top : pane.scrollTop;
      // The score is already the last control in the details column.
      const atScore = rating.current?.contains(source);
      const headings = [...region.querySelectorAll("section, .ac-info-detail")].map(node =>
        (node.getBoundingClientRect().top - top) * sign);
      const step = down && atScore ? 0 : gameInfoStep(bottom - top, remaining, headings);
      const start = pane.scrollTop;
      if (step) pane.scrollTop += sign * step;
      if (Math.abs(pane.scrollTop - start) > 1) {
        if (!event.detail.is_repeat) playDeckySteamNavigationSound(pane.ownerDocument);
      } else if (down) {
        lastReader.current = side ? rating.current ?? details.current ?? reader : reader;
        const first = root.querySelector<HTMLElement>(gameInfoAction);
        if (moveGameInfoFocus(event, direction, first)) return;
      } else if (side) {
        if (moveGameInfoFocus(event, direction, reader)) pane.scrollTop = 0;
      } else {
        const tab = pane.ownerDocument.getElementById(pane.getAttribute("aria-labelledby") ?? "")
          ?? root.closest("[data-ac-library-layout], [data-ac-game-page-style]")?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
        if (moveGameInfoFocus(event, direction, tab ?? null)) return;
        return;
      }
    } else return;
    event.preventDefault();
    event.stopPropagation();
  };
  const prose = [["gameInfoAbout", facts.description], ["gameInfoStory", facts.story],
    ["gameInfoGameplay", facts.gameplay], ["gameInfoEdition", facts.edition]] satisfies readonly [NativeSteamMessage, string | undefined][];
  const showReference = reference && [facts.description, facts.story, facts.gameplay].some(part =>
    part !== undefined && [reference.description, reference.story, reference.gameplay].includes(part));
  const showPackSource = packUrl && wiki && [facts.description, facts.story, facts.gameplay].some(part =>
    part !== undefined && [wiki.description, wiki.story, wiki.gameplay].includes(part));
  const split = /^Dragon Ball Z:\s+(.+)$/u.exec(title);
  const moveFromAction = (event: GamepadEvent) => {
    const root = rootRef.current;
    const current = (event.target as HTMLElement | null)?.closest<HTMLElement>(gameInfoAction);
    if (!root || !current || !root.contains(current)) return;
    const footer = current.closest(".ac-info-actions");
    const buttons = [...root.querySelectorAll<HTMLElement>(gameInfoAction)];
    const index = buttons.indexOf(current);
    const { DIR_LEFT, DIR_RIGHT, DIR_UP, DIR_DOWN } = GamepadButton;
    const direction = event.detail.button;
    if (direction === DIR_LEFT || direction === DIR_RIGHT) {
      if (!footer) { event.preventDefault(); event.stopPropagation(); return; }
      const sibling = buttons[index + (direction === DIR_RIGHT ? 1 : -1)];
      if (sibling && footer.contains(sibling)
        && Math.abs(sibling.getBoundingClientRect().top - current.getBoundingClientRect().top) <= 2
        && moveGameInfoFocus(event, direction, sibling)) return;
    } else if (direction === DIR_UP || direction === DIR_DOWN) {
      const down = direction === DIR_DOWN;
      const footerButtons = buttons.filter(action => footer?.contains(action));
      const sibling = footer ? neighboringFooterRow(footerButtons, current, down) : buttons[index + (down ? 1 : -1)];
      const previousSet = buttons.filter(action => action.matches(".ac-info-set")).at(-1);
      const reader = lastReader.current?.isConnected ? lastReader.current : content.current;
      const next = sibling ?? (down ? firstSteamGameInfoControl(root) ?? null
        : (footer ? previousSet : undefined) ?? reader);
      if (down && footer && !sibling) lastFooterAction.current = current;
      if (moveGameInfoFocus(event, direction, next)) return;
    } else {
      return;
    }
    // At an edge, keep focus in the current row rather than letting Steam jump past the portal.
    event.preventDefault();
    event.stopPropagation();
  };
  return <section ref={rootRef} className="ac-game-info" data-ac-native-game-info={appId}>
    <style>{css}</style>
    <Focusable ref={content} role="region" tabIndex={0} noFocusRing className="ac-info-read" aria-label={t("gameInfoAbout")}
      {...{ focusable: true, scrollOnFocus: false }} onGamepadDirection={navigateReader}>
      <header className="ac-info-hero">
        {hero.length > 0 && <ImageChoices key={hero.join("|")} urls={hero} className="ac-info-backdrop" />}
        {cover.length > 0 && <ImageChoices key={cover.join("|")} urls={cover} className="ac-info-cover" />}
        <div>
          {badges.map(badge => <span key={badge} className="ac-info-platform">{badge}</span>)}
          <h1>{split ? <>Dragon Ball Z<span>{split[1]}</span></> : title}</h1>
          {facts.genre && <p>{facts.genre}</p>}
        </div>
      </header>
      {(prose.some(([, value]) => value) || visible.length > 0 || metascore) && <div className="ac-info-grid">
        {prose.some(([, value]) => value) && <div className="ac-info-panel ac-info-prose">
          {prose.map(([label, value]) => value && <section key={label}>
            <h2>{t(label)}</h2><p>{value}</p>
          </section>)}
          {(showReference || showPackSource) && <p className="ac-info-credit">
            {t(showPackSource && locale !== "en" ? "gameInfoWikiTranslated" : "gameInfoWikiCredit")}
          </p>}
        </div>}
        {(visible.length > 0 || metascore) && <Focusable ref={details} className="ac-info-panel ac-info-detail"
          role="region" aria-label={t("gameInfoDetails")} tabIndex={0} noFocusRing
          {...{ focusable: true, scrollOnFocus: false }} onGamepadDirection={navigateReader}>
          <h2>{t("gameInfoDetails")}</h2>
          {visible.length > 0 && <dl className="ac-info-facts">
            {visible.map(([label, value]) => <div key={label}><dt>{t(label)}</dt><dd>{value}</dd></div>)}
          </dl>}
          {metascore && <div className="ac-info-score-line">
            <DialogButton ref={rating} className="ac-info-score" onGamepadDirection={navigateReader}
              onClick={() => Navigation.NavigateToExternalWeb(metascore.url)}>
              Metascore <strong>{formatNativeSteamNumber(metascore.score)} / 100</strong>
            </DialogButton>
          </div>}
        </Focusable>}
      </div>}
    </Focusable>
    {!!model.sets?.length && <section className="ac-info-panel ac-info-sets"><h2>{t("gameInfoIncluded")}</h2>
      {model.sets.map((set, index) => <Action key={`${index}:${set.title}`} id={`set:${index}`} appId={appId} target={set.target} onDirection={moveFromAction} row>
        <strong>{set.title}</strong><meter aria-label={t("achievementProgress", { earned: set.earned, total: set.total })} value={set.earned} max={Math.max(1, set.total)} />
        <span>{formatNativeSteamNumber(set.earned)} / {formatNativeSteamNumber(set.total)}</span>
      </Action>)}
    </section>}
    <section className="ac-info-panel ac-info-copy"><div><h2>{t("gameInfoCopy")}</h2><p>{[model.provider, model.achievements, score].filter(Boolean).join(" · ")}</p></div>
      <Focusable className="ac-info-actions" flow-children="left-right" noFocusRing tabIndex={-1}>
        {(model.achievements || steam) && <Action id="achievements" appId={appId} onDirection={moveFromAction}>{t("viewAchievements")}</Action>}
        <DialogButton data-ac-game-info-action="igdb" className="ac-info-open" onGamepadDirection={moveFromAction}
          onClick={() => Navigation.NavigateToExternalWeb(igdbUrl)}>{catalogFacts?.igdbUrl ? "IGDB" : t("gameInfoSearchIgdb")}</DialogButton>
        {sourceUrl && <DialogButton data-ac-game-info-action="source" className="ac-info-open" onGamepadDirection={moveFromAction}
          onClick={() => Navigation.NavigateToExternalWeb(sourceUrl)}>{t("gameInfoSource")}</DialogButton>}
        {showReference && <DialogButton data-ac-game-info-action="reference" className="ac-info-open" onGamepadDirection={moveFromAction}
          onClick={() => Navigation.NavigateToExternalWeb(reference.url)}>{t("gameInfoWikiArticle")}</DialogButton>}
        {showPackSource && (!showReference || reference.url !== packUrl) &&
          <DialogButton data-ac-game-info-action="original" className="ac-info-open" onGamepadDirection={moveFromAction}
            onClick={() => Navigation.NavigateToExternalWeb(packUrl)}>{t("gameInfoWikiArticle")} (EN)</DialogButton>}
        {(showReference || showPackSource) && <DialogButton data-ac-game-info-action="license" className="ac-info-open" onGamepadDirection={moveFromAction}
          onClick={() => Navigation.NavigateToExternalWeb("https://creativecommons.org/licenses/by-sa/4.0/")}>CC BY-SA 4.0</DialogButton>}
      </Focusable>
    </section>
  </section>;
}
