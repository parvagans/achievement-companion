import { MilestoneToastBadge } from "./ac-milestone-symbol";
import { markKind, milestoneSymbols, milestoneTitle } from "./decky-milestone-labels";
import type { ToastNotification } from "@decky/api";
import type { SteamToastAchievement } from "./decky-steam-achievement-toast-events";
import { readSteamAchievementSoundSetting } from "./decky-steam-achievement-toast-runtime";
import { resolveSteamAchievementToastSound } from "./decky-steam-achievement-toast-audio";
import { readDeckySettings } from "./decky-settings";
import { emulatorToastDurationMs, emulatorToastGapMs } from "./providers/emulator-achievement-toast";
import { createEmulatorToastPlayback, EmulatorToastHeading, emulatorToastSoundOptions, getEmulatorToastLayout } from "./providers/emulator-toast-presentation";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { watchSteamHero, type SteamHeroStores } from "./decky-steam-game-artwork";
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { showConsoleStyleAchievementToast, rareToastEnabled, toastHeading } from "./providers/emulator-toast-styles";
import { nativeSteamText as t } from "./native-localization";

const popup = ".DeckyGamepadUIPopupToast.ac-steam-achievement-toast";
const css = `
${popup} {
  pointer-events: none; box-sizing: border-box; display: grid; align-items: center;
  grid-template-columns: 52px minmax(0, 1fr); gap: 12px; height: auto; min-height: 70px; width: 100%; padding: 8px 13px 8px 9px;
  --ac-toast-accent: #8bd2ff; --ac-toast-art-edge: #bad8fb38;
  border: 1px solid #b1ccef4d; border-inline-start: 2px solid var(--ac-toast-accent); border-radius: 9px;
  color: #f0f5fc; background: linear-gradient(122deg, #27374a, #1b2735 49%, #141e2a);
  box-shadow: 0 7px 18px #04080db5, inset 0 1px #f3fbff24, inset 0 -1px #0c1525;
  animation: ac-native-steam-toast-in 245ms cubic-bezier(.15,.7,.25,1) both;
}
${popup}.ac-steam-achievement-complete {
  --ac-toast-accent: #ffdc94; --ac-toast-art-edge: #ffdc949c;
  background: linear-gradient(124deg, #3b3330, #28272b 54%, #202638);
}
${popup}.ac-steam-achievement-rare {
  --ac-toast-art-edge: #ffdc94a6; --ac-toast-accent: #ffda83;
  box-shadow: inset 0 0 12px #ffcc4933, 0 0 9px #ffcb5845;
}
${popup} > :has(> .ac-steam-achievement-art) { grid-column: 1; width: 52px; height: 52px; margin: 0; }
${popup} .ac-steam-achievement-copy { grid-column: 2; min-width: 0; margin: 0; padding: 0; color: inherit; }
${popup} .ac-steam-achievement-copy > :has(.ac-steam-achievement-event),
${popup} .ac-steam-achievement-copy > :has(.ac-steam-achievement-event) > * { height: auto; max-height: none; white-space: normal; }
${popup} .ac-steam-achievement-event { display: block; white-space: normal; color: var(--ac-toast-accent); font-size: .8125rem; font-weight: 650; }
${popup} .ac-steam-achievement-copy > :has(> .ac-steam-achievement-text) { height: auto; overflow: visible; white-space: normal; }
${popup} .ac-steam-achievement-text { display: grid; gap: 2px; min-width: 0; }
${popup} .ac-steam-achievement-name {
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden;
  overflow-wrap: anywhere; color: #f0f5fc; font-size: 1.08rem; line-height: 1.18; font-weight: 740;
}
${popup} .ac-steam-achievement-game { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #b9c9d8; font-size: .8125rem; }
${popup} .ac-steam-achievement-art {
  box-sizing: border-box; display: grid; place-items: center; position: relative; flex: none;
  width: 52px; height: 52px; overflow: hidden; border-radius: 6px; border: 1px solid var(--ac-toast-art-edge);
  color: var(--ac-toast-accent); background: linear-gradient(150deg, #273b51, #101c29);
}
${popup} .ac-steam-achievement-art > svg { width: 28px; height: 28px; }
${popup} .ac-steam-achievement-art img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
${popup} .ac-steam-achievement-art img[hidden] + .ac-ctoast__mile { display: none !important; }
@keyframes ac-native-steam-toast-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { ${popup} { animation: none; } }
`;

// Decky mounts the notification in a separate window. Load images there so
// local Steam URLs use the correct document and never delay the notification.
function SteamToastBackdrop({ appId }: { appId: number }) {
  const marker = useRef<HTMLSpanElement>(null);
  const [host, setHost] = useState<HTMLElement>();
  const [sources, setSources] = useState<readonly string[]>([]);
  useLayoutEffect(() => {
    const target = marker.current?.closest<HTMLElement>(popup);
    if (!target) return;
    setHost(target);
    return watchSteamHero(globalThis as SteamHeroStores, appId, next => {
      setSources(next.map(source => source.url));
    }, "toast");
  }, [appId]);
  const url = sources[0];
  function failed(src: string) {
    // Ignore errors from an old request after Steam has supplied new artwork.
    setSources(current => current[0] === src ? current.slice(1) : current);
  }
  return <>
    <span ref={marker} hidden />
    {host && url && createPortal(<img key={url} className="ac-steam-toast-backdrop" alt="" aria-hidden="true"
      src={url} decoding="async" onError={() => failed(url)} onLoad={({ currentTarget }) => {
        if (currentTarget.naturalWidth <= 1 || currentTarget.naturalHeight <= 1) failed(url);
        else currentTarget.classList.add("ac-loaded");
      }} />, host)}
  </>;
}

export async function showSteamAchievement(
  unlock: SteamToastAchievement, isCurrent: () => boolean, preview = false, shortcut = false,
): Promise<ToastNotification | undefined> {
  if (!isCurrent()) return undefined;
  const { steamAchievementToast: settings, steamToastBackdrop } = readDeckySettings();
  const completion = unlock.total !== undefined;
  const sound = await resolveSteamAchievementToastSound(settings, completion,
    !shortcut && !preview && readSteamAchievementSoundSetting() !== "disabled");
  if (!isCurrent()) return undefined;
  const playback = createEmulatorToastPlayback(sound, () => isCurrent()
    && (shortcut || preview || readSteamAchievementSoundSetting() === "disabled"), preview ? undefined : "steam");
  const award = unlock.milestone;
  const heading = award ? milestoneTitle(award, unlock.globalRate) : t(completion ? "steamToastAllUnlocked" : "xeniaAchievementUnlocked");
  const title = completion && unlock.game ? unlock.game : unlock.title;
  const art = completion ? unlock.gameArt ?? unlock.art : unlock.art;
  if (settings.style) {
    return showConsoleStyleAchievementToast(settings.style, "steam", settings,
      { title, art, milestone: award, completed: completion, globalRate: unlock.globalRate }, heading, sound, isCurrent, playback);
  }
  const { toaster } = await import("@decky/api");
  if (!isCurrent()) return undefined;
  const detail = award?.kind === "first" && unlock.firstTotal
    ? [unlock.game, t("achievementProgress", { earned: 1, total: unlock.firstTotal })].filter(Boolean).join(" · ")
    : unlock.total === undefined ? unlock.game : t("achievementProgress", { earned: unlock.total, total: unlock.total });
  const hero = steamToastBackdrop && (preview ? 620 : unlock.appId);
  const background = hero ? `
    ${popup}.ac-steam-art-${unlock.appId} {
      isolation: isolate; position: relative; overflow: hidden;
    }
    ${popup}.ac-steam-art-${unlock.appId} > img.ac-steam-toast-backdrop {
      position: absolute; inset: -4px auto auto 12%; z-index: -1; opacity: 0;
      width: calc(88% + 4px); height: calc(100% + 8px); object-fit: cover;
      filter: blur(1.25px) saturate(1.2);
      mask-image: linear-gradient(90deg, transparent, black 44%);
    }
    ${popup}.ac-steam-art-${unlock.appId} > img.ac-steam-toast-backdrop.ac-loaded { opacity: 1; }
    ${popup}.ac-steam-art-${unlock.appId}:has(> .ac-steam-toast-backdrop.ac-loaded)::after {
      content: ""; position: absolute; inset: 0; z-index: -1;
      background: linear-gradient(90deg, #102035 0%, #0c192bde 30%, #09121e92 58%, #06142412 95%),
        linear-gradient(180deg, #050e1db0, transparent 56%, #050e1d75);
      box-shadow: inset 0 1px #ffffff24, inset 0 -1px #0004;
    }
    ${popup}.ac-steam-art-${unlock.appId} .ac-steam-achievement-copy { text-shadow: 0 1px 3px #000, 0 0 6px #000b; }
    ${popup}.ac-steam-art-${unlock.appId} .ac-steam-achievement-game { color: #d3e2ef; }
    ${popup}.ac-steam-art-${unlock.appId}.ac-steam-achievement-rare {
      box-shadow: 0 0 7px #ffcb5845; border-color: #ffda8370; border-inline-start-color: var(--ac-toast-accent);
    }
  ` : "";
  const appearance = completion ? " ac-steam-achievement-complete"
    : rareToastEnabled(unlock.globalRate) ? " ac-steam-achievement-rare" : "";
  const kind = award && markKind(award);
  const accent = kind ? milestoneSymbols[kind].color : "";
  const awardCss = award ? popup + ".ac-mile-" + kind + " { --ac-toast-accent:" + accent
    + "; --ac-toast-art-edge:" + accent + "ad; border-inline-start:3px solid " + accent
    + "; box-shadow:inset 0 0 24px " + accent + "22,0 0 9px " + accent + "55; }" : "";
  return toaster.toast({
    duration: emulatorToastDurationMs, expiration: emulatorToastDurationMs + emulatorToastGapMs, showToast: true,
    showNewIndicator: false, ...emulatorToastSoundOptions(sound),
    className: "ac-steam-achievement-toast" + appearance + (award ? " ac-mile-" + kind : "") + (hero ? " ac-steam-art-" + unlock.appId : ""),
    contentClassName: "ac-steam-achievement-copy",
    logo: <span className="ac-steam-achievement-art" aria-hidden="true"><DeckyQamDesignIcon name="trophy" />{art && <img src={art} alt=""
      onError={event => { event.currentTarget.hidden = true; }} />}
      {art && kind && <MilestoneToastBadge kind={kind} />}</span>,
    title: <EmulatorToastHeading title={award ? heading : toastHeading(heading, unlock.globalRate, completion)} className="ac-steam-achievement-event" popup={popup} css={css + background + awardCss}
      layout={getEmulatorToastLayout("steam", settings)} play={playback} />,
    body: <span className="ac-steam-achievement-text">
      {!!hero && <SteamToastBackdrop appId={hero} />}
      <strong className="ac-steam-achievement-name">{title}</strong>
      <span className="ac-steam-achievement-game">{detail}</span></span>,
  });
}

export function previewDeckySteamAchievementToast(completion: boolean, isCurrent: () => boolean = () => true) {
  return showSteamAchievement({
    appId: 0, id: "preview", unlockedAt: 0, title: t("steamToastSampleEarned"), game: t("steamToastSampleGame"),
    ...(completion ? { total: 24 } : { globalRate: 6.4 }),
  }, isCurrent, true);
}
