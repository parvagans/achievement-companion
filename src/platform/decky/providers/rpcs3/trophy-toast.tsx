import type { EmulatorToastMode } from "@core/settings";
import { readDeckySettings } from "../../decky-settings";
import { callDeckyBackendMethod } from "../../decky-backend-bridge";
import type { NativeTrophyGrade } from "../../decky-native-steam-achievement-types";
import { nativeTrophyGradeIcon } from "../../decky-native-trophy-grade-icon";
import { nativeSteamText as t } from "../../native-localization";
import {
  emulatorToastDurationMs as duration, emulatorToastGapMs,
  startEmulatorAchievementToasts, type EmulatorUnlock,
} from "../emulator-achievement-toast";
import {
  createEmulatorToastPlayback, EmulatorToastHeading, emulatorToastSoundOptions,
  getEmulatorToastLayout, resolveEmulatorToastSound,
} from "../emulator-toast-presentation";

interface TrophyUnlock extends EmulatorUnlock {
  readonly id: string;
  readonly grade: NativeTrophyGrade | "unknown";
  readonly iconUrl?: string;
}

function isTrophy(row: EmulatorUnlock): row is TrophyUnlock {
  const { grade, iconUrl } = row as Partial<TrophyUnlock>;
  return typeof row.id === "string" && /^NPWR[0-9]{5}_[0-9]{2}:[0-9]{1,3}$/u.test(row.id)
    && (grade === "bronze" || grade === "silver" || grade === "gold" || grade === "platinum" || grade === "unknown")
    && (iconUrl === undefined || (typeof iconUrl === "string" && iconUrl.length <= 132_000
      && /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/u.test(iconUrl)));
}

const popup = ".DeckyGamepadUIPopupToast.ac-rpcs3-trophy-toast";
const toastCss = `
  ${popup} {
    pointer-events: none;
    box-sizing: border-box;
    display: grid;
    align-items: center;
    grid-template-columns: 44px minmax(0, 1fr);
    gap: 10px;
    min-height: 60px;
    width: 100%;
    padding: 7px 12px 7px 8px;
    border: 1px solid #929eaa70;
    border-radius: 6px;
    background: linear-gradient(180deg, #363b42fa, #1d2026fa);
    box-shadow: inset 0 1px #eff4ff1c, 0 2px 6px #0006;
    color: #f4f6fb;
    animation: ac-rpcs3-trophy-in ${duration}ms ease both;
  }
  ${popup} .ac-rpcs3-trophy-copy { min-width: 0; padding: 0; color: inherit; }
  ${popup} .ac-rpcs3-trophy-name {
    display: flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
  }
  ${popup} .ac-rpcs3-trophy-name > span {
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .ac-rpcs3-trophy-art {
    display: block;
    width: 44px;
    height: 44px;
    object-fit: contain;
    flex-shrink: 0;
  }
  .ac-rpcs3-trophy-grade { width: 16px; height: 16px; flex-shrink: 0; }
  @keyframes ac-rpcs3-trophy-in {
    0% { opacity: 0; transform: translateX(14px); }
    7%, 91% { opacity: 1; transform: none; }
    100% { opacity: 0; transform: translateX(10px); }
  }
  @media (prefers-reduced-motion: reduce) { ${popup} { animation: none; } }
`;

async function showTrophy(
  unlock: Pick<TrophyUnlock, "title" | "grade" | "iconUrl">,
  isCurrent: () => boolean,
  mode: "ac" | "steam",
  heading = t("rpcs3TrophyUnlocked"),
) {
  const { toaster } = await import("@decky/api");
  if (!isCurrent()) return undefined;
  const grade = unlock.grade === "unknown" ? undefined : nativeTrophyGradeIcon(unlock.grade);
  const art = unlock.iconUrl ?? grade?.src;
  const logo = art === undefined ? undefined : <img className="ac-rpcs3-trophy-art" src={art} alt="" />;
  const common = { duration, showToast: true, ...(logo === undefined ? {} : { logo }) };
  if (mode === "steam") {
    return toaster.toast({ ...common, title: heading, body: unlock.title,
      ...(grade === undefined ? {} : { subtext: grade.alt }), playSound: true });
  }
  const settings = readDeckySettings().emulatorToastByConsole.rpcs3;
  const sound = await resolveEmulatorToastSound("rpcs3", settings.sound);
  if (!isCurrent()) return undefined;
  return toaster.toast({
    ...common,
    title: <EmulatorToastHeading title={heading} popup={popup} css={toastCss}
      layout={getEmulatorToastLayout("rpcs3", settings)} play={createEmulatorToastPlayback(sound, isCurrent)} />,
    body: <span className="ac-rpcs3-trophy-name">
      {grade === undefined ? null : <img className="ac-rpcs3-trophy-grade" {...grade} />}
      <span>{unlock.title}</span>
    </span>,
    className: "ac-rpcs3-trophy-toast",
    contentClassName: "ac-rpcs3-trophy-copy",
    expiration: duration + emulatorToastGapMs,
    ...emulatorToastSoundOptions(sound), showNewIndicator: false,
  });
}

export function previewRpcs3TrophyToast() {
  return showTrophy({ title: t("emulatorToastSampleTrophy"), grade: "silver" },
    () => true, "ac", t("emulatorToastPreviewHeading"));
}

export function startRpcs3TrophyToasts(
  appId: number, currentViewer: () => string | undefined, allowFirstSnapshot: boolean,
  mode: Exclude<EmulatorToastMode, "off">, opticalDisc: boolean,
): () => void {
  return startEmulatorAchievementToasts({
    appId, currentViewer, allowFirstSnapshot, providerId: "rpcs3", readRow: isTrophy,
    load: (viewer, _launch, revision) => callDeckyBackendMethod("get_rpcs3_achievement_toast_progress", {
      appid: String(appId), steamId64: viewer, useSavedDiscMatch: opticalDisc, revision: revision ?? "",
    }),
    show: (unlock, isCurrent) => showTrophy(unlock, isCurrent, mode),
  });
}
