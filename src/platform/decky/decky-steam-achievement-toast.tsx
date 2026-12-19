import type { ToastNotification } from "@decky/api";
import type { SteamToastAchievement } from "./decky-steam-achievement-toast-events";
import { readSteamAchievementSoundSetting } from "./decky-steam-achievement-toast-runtime";
import { resolveSteamAchievementToastSound } from "./decky-steam-achievement-toast-audio";
import { readDeckySettings } from "./decky-settings";
import { emulatorToastDurationMs, emulatorToastGapMs } from "./providers/emulator-achievement-toast";
import { createEmulatorToastPlayback, EmulatorToastHeading, emulatorToastSoundOptions, getEmulatorToastLayout } from "./providers/emulator-toast-presentation";
import { showConsoleStyleAchievementToast } from "./providers/emulator-toast-styles";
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
${popup}.ac-steam-achievement-rare { --ac-toast-art-edge: #ffdc94a6; }
${popup} > :has(> .ac-steam-achievement-art) { grid-column: 1; width: 52px; height: 52px; margin: 0; }
${popup} .ac-steam-achievement-copy { grid-column: 2; min-width: 0; margin: 0; padding: 0; color: inherit; }
${popup} .ac-steam-achievement-event { display: block; color: var(--ac-toast-accent); font-size: .8125rem; font-weight: 650; }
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
${popup} .ac-steam-achievement-art::before {
  content: ""; width: 16px; height: 16px; transform: rotate(45deg); border: 2px solid currentColor; border-radius: 2px;
}
${popup} .ac-steam-achievement-art img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
@keyframes ac-native-steam-toast-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { ${popup} { animation: none; } }
`;

export async function showSteamAchievement(
  unlock: SteamToastAchievement, isCurrent: () => boolean, preview = false,
): Promise<ToastNotification | undefined> {
  if (!isCurrent()) return undefined;
  const settings = readDeckySettings().steamAchievementToast;
  const completion = unlock.total !== undefined;
  const sound = await resolveSteamAchievementToastSound(settings, completion,
    !preview && readSteamAchievementSoundSetting() !== "disabled");
  if (!isCurrent()) return undefined;
  const playback = createEmulatorToastPlayback(sound, () => isCurrent()
    && (preview || readSteamAchievementSoundSetting() === "disabled"), preview ? undefined : "steam");
  const heading = t(completion ? "steamToastAllUnlocked" : "xeniaAchievementUnlocked");
  const title = completion && unlock.game ? unlock.game : unlock.title;
  const art = completion ? unlock.gameArt ?? unlock.art : unlock.art;
  if (settings.style) {
    return showConsoleStyleAchievementToast(settings.style, "steam", settings,
      { title, art, completed: completion }, heading, sound, isCurrent, playback);
  }
  const { toaster } = await import("@decky/api");
  if (!isCurrent()) return undefined;
  const detail = unlock.total === undefined ? unlock.game : t("achievementProgress", { earned: unlock.total, total: unlock.total });
  const appearance = completion ? " ac-steam-achievement-complete"
    : unlock.globalRate !== undefined && unlock.globalRate < 10 ? " ac-steam-achievement-rare" : "";
  return toaster.toast({
    duration: emulatorToastDurationMs, expiration: emulatorToastDurationMs + emulatorToastGapMs, showToast: true,
    showNewIndicator: false, ...emulatorToastSoundOptions(sound),
    className: "ac-steam-achievement-toast" + appearance, contentClassName: "ac-steam-achievement-copy",
    logo: <span className="ac-steam-achievement-art" aria-hidden="true">{art && <img src={art} alt=""
      onError={event => { event.currentTarget.hidden = true; }} />}</span>,
    title: <EmulatorToastHeading title={heading} className="ac-steam-achievement-event" popup={popup} css={css}
      layout={getEmulatorToastLayout("steam", settings)} play={playback} />,
    body: <span className="ac-steam-achievement-text"><strong className="ac-steam-achievement-name">{title}</strong>
      <span className="ac-steam-achievement-game">{detail}</span></span>,
  });
}

export function previewDeckySteamAchievementToast(completion: boolean, isCurrent: () => boolean = () => true) {
  return showSteamAchievement({
    appId: 0, id: "preview", unlockedAt: 0, title: t("steamToastSampleEarned"), game: t("steamToastSampleGame"),
    ...(completion ? { total: 24 } : {}),
  }, isCurrent, true);
}
