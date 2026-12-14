import xbox360Medallion from "./assets/achievement-badge/xbox-360-medallion.svg";
import { formatNativeSteamNumber, formatNativeSteamPercent, nativeSteamText as t } from "./native-localization";
import { emulatorToastDurationMs } from "./providers/emulator-achievement-toast";

export const replayToastWidthFraction = 0.39;
export const replayToastBottomFraction = 0.08;

export interface ClipPlaybackClock {
  GetCurrentPlaybackGlobalMS?(): { readonly nGlobalOffsetMS?: number } | null | undefined;
  GetGlobalMSPlaytime?(): { readonly valMS?: number | null } | null | undefined;
}

export function readAchievementClipPlaybackTime(clock: ClipPlaybackClock, mediaTimeSeconds: number): number | undefined {
  // Steam's MediaSource keeps the gameplay timestamps. In Clips mode the
  // coordinator maps them to the saved clip's zero-based timeline.
  const liveOffset = clock.GetCurrentPlaybackGlobalMS?.()?.nGlobalOffsetMS;
  if (typeof liveOffset === "number" && Number.isFinite(liveOffset)) return liveOffset;
  const displayOffset = clock.GetGlobalMSPlaytime?.()?.valMS;
  if (typeof displayOffset === "number" && Number.isFinite(displayOffset)) return displayOffset;
  if (!clock.GetCurrentPlaybackGlobalMS && !clock.GetGlobalMSPlaytime && Number.isFinite(mediaTimeSeconds)) {
    return mediaTimeSeconds * 1_000;
  }
  return undefined;
}

interface ReplayAchievement {
  readonly title: string;
  readonly gamerscore: number;
  readonly completed?: boolean;
  readonly replayToast?: boolean;
  readonly toastAtMs?: number;
  readonly durationMs: number;
}

export function achievementClipToastWindow(clip: ReplayAchievement): { startMs: number; endMs: number } | undefined {
  const startMs = clip.toastAtMs;
  if (clip.replayToast === false || startMs === undefined || !Number.isSafeInteger(startMs) || startMs < 0 || startMs >= clip.durationMs) return undefined;
  return { startMs, endMs: Math.min(startMs + emulatorToastDurationMs, clip.durationMs) };
}

export async function renderAchievementClipToast(clip: ReplayAchievement): Promise<{ png: string; widthFraction: number }> {
  const sphere = new Image();
  sphere.src = xbox360Medallion;
  await sphere.decode();
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("Clip toast requires a 2D canvas");

  const heading = clip.completed ? t("emulatorToastCompleted", { percent: formatNativeSteamPercent(1) }) : t("xeniaAchievementUnlocked");
  const score = `${formatNativeSteamNumber(clip.gamerscore)}G · `;
  const textStart = 65;
  const textEndPadding = 20;
  const headingFont = "600 18px Arial, sans-serif";
  const scoreFont = "600 17px Arial, sans-serif";
  const titleFont = "17px Arial, sans-serif";
  context.font = headingFont;
  const headingWidth = context.measureText(heading).width;
  context.font = scoreFont;
  const scoreWidth = context.measureText(score).width;
  context.font = titleFont;
  const width = Math.min(412, Math.ceil(textStart + textEndPadding + Math.max(headingWidth, scoreWidth + context.measureText(clip.title).width)));
  const height = 64;
  canvas.width = width * 2;
  canvas.height = height * 2;
  context.scale(2, 2);

  const glass = context.createLinearGradient(0, 0, 0, height);
  glass.addColorStop(0, "#79807d");
  glass.addColorStop(0.19, "#575e5b");
  glass.addColorStop(0.49, "#373d3a");
  glass.addColorStop(1, "#202622");
  context.beginPath();
  context.roundRect(1, 1, width - 2, height - 2, height / 2);
  context.fillStyle = glass;
  context.fill();
  context.lineWidth = 2;
  context.strokeStyle = "#9fa8a1";
  context.stroke();

  const ring = context.createConicGradient(-Math.PI, 34, 32);
  ring.addColorStop(0, "#82bd2a");
  ring.addColorStop(0.24, "#82bd2a");
  ring.addColorStop(0.25, "#252b25");
  ring.addColorStop(0.26, "#858b85");
  ring.addColorStop(1, "#858b85");
  context.beginPath();
  context.arc(34, 32, 22.5, 0, Math.PI * 2);
  context.fillStyle = ring;
  context.fill();
  context.lineWidth = 1;
  context.strokeStyle = "#202722";
  context.stroke();
  context.save();
  context.beginPath();
  context.arc(34, 32, 19.5, 0, Math.PI * 2);
  context.clip();
  context.drawImage(sphere, 14.5, 12.5, 39, 39);
  context.restore();

  context.fillStyle = "#fcfdf9";
  context.font = headingFont;
  context.fillText(heading, textStart, 26, width - textStart - textEndPadding);
  context.fillStyle = "#dceaba";
  context.font = scoreFont;
  context.fillText(score, textStart, 48);
  context.fillStyle = "#f1f3ef";
  context.font = titleFont;
  const titleSpace = width - textStart - scoreWidth - textEndPadding;
  let title = clip.title;
  if (context.measureText(title).width > titleSpace) {
    const characters = [...title].slice(0, 100);
    while (characters.length > 0 && context.measureText(`${characters.join("")}…`).width > titleSpace) characters.pop();
    title = `${characters.join("").trimEnd()}…`;
  }
  context.fillText(title, textStart + scoreWidth, 48, titleSpace);
  return { png: canvas.toDataURL("image/png"), widthFraction: replayToastWidthFraction * width / 412 };
}
