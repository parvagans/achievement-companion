import { recordSupportDiagnostic } from "../decky-support-diagnostics";
import type { EmulatorToastConsole, EmulatorToastPreferences } from "@core/settings";
import { useLayoutEffect, useRef } from "react";
import { callDeckyBackendMethod } from "../decky-backend-bridge";
import { nativeSteamText } from "../native-localization";
import { emulatorToastDurationMs, emulatorToastGapMs, placeEmulatorToast, silentSteamToastType } from "./emulator-achievement-toast";

export type AchievementToastSource = EmulatorToastConsole | "steam";

const layouts = {
  steam: { width: 344, position: "bottom-right", leftInset: "20px", rightInset: "20px" },
  xenia: { width: 420, position: "bottom-center", leftInset: "16px", rightInset: "16px" },
  // The left-aligned Steam notification window adds 20 CSS px before the card.
  rpcs3: { width: 328, position: "top-right", leftInset: "calc(5vw - 20px)", rightInset: "5vw" },
  shadps4: { width: 350, position: "top-left", leftInset: "-20px", rightInset: "0px" },
  pcsx2: { width: 360, position: "top-right", leftInset: "8px", rightInset: "16px" },
} as const;
const sizeScales = { small: .82, medium: 1, large: 1.18 } as const;

export function getEmulatorToastLayout(
  platform: AchievementToastSource, settings: Pick<EmulatorToastPreferences, "position" | "size">, source = platform,
) {
  const { width, leftInset, rightInset } = layouts[platform];
  const position = settings.position === "default" ? layouts[source].position : settings.position;
  const scale = sizeScales[settings.size];
  const [vertical, horizontal] = position.split("-");
  const center = horizontal === "center";
  const margin = center ? "24px" : platform === "rpcs3" ? "max(32px, 5vw)" : "32px";
  return {
    scale,
    rules: `
      left: ${center ? "50%" : horizontal === "left" ? leftInset : "auto"} !important;
      right: ${horizontal === "right" ? rightInset : "auto"} !important;
      top: ${vertical === "top" ? "16px" : "auto"} !important;
      bottom: ${vertical === "bottom" ? "28px" : "auto"} !important;
      translate: ${center ? "-50% 0" : "none"};
      width: min(${Math.round(width * scale)}px, calc(100vw - ${margin})) !important;
      height: ${Math.round((platform === "xenia" ? 76 : 96) * scale)}px !important;
      margin: 0 !important;
    `,
  };
}

export type ToastSound = "steam" | "chime" | "completion-chime" | "silent" | { readonly audio: string };
const audioUri = /^data:audio\/(?:mpeg|wav|ogg);base64,[A-Za-z0-9+/]+={0,2}$/u;

export async function loadClip(method: string, ...args: (string | boolean)[]): Promise<{ readonly audio: string } | undefined> {
  const audio = await callDeckyBackendMethod<unknown>(method, ...args).catch(() => undefined);
  return typeof audio === "string" && audio.length <= 1_398_140 && audioUri.test(audio) ? { audio } : undefined;
}

export async function resolveEmulatorToastSound(
  platform: EmulatorToastConsole, preference: EmulatorToastPreferences["sound"], completion = false,
): Promise<ToastSound> {
  if (preference === "silent" || preference === "chime") return preference;
  if (preference === "custom") {
    const clip = completion ? await loadClip("get_emulator_toast_sound", platform, true)
      : await loadClip("get_emulator_toast_sound", platform);
    if (clip) return clip;
  }
  if (completion) return "completion-chime";
  if (platform === "xenia") return await loadClip("get_xenia_unlock_chime") ?? "steam";
  if (platform === "pcsx2") return "chime";
  return await loadClip(platform === "shadps4" ? "get_shadps4_unlock_chime" : "get_rpcs3_unlock_chime") ?? "chime";
}

export function emulatorToastSoundOptions(sound: ToastSound) {
  return sound === "steam" ? { playSound: true } : { playSound: false, sound: 0, eType: silentSteamToastType };
}

export async function previewSteamAchievementToast() {
  const { toaster } = await import("@decky/api");
  return toaster.toast({
    title: nativeSteamText("emulatorToastPreviewHeading"),
    body: nativeSteamText("emulatorToastSampleAchievement"),
    duration: emulatorToastDurationMs,
    expiration: emulatorToastDurationMs + emulatorToastGapMs,
    showToast: true,
    playSound: true,
    showNewIndicator: false,
  });
}

function playBuiltInChime(isCurrent: () => boolean, completion: boolean,
  report: (played: boolean) => void): (() => void) | undefined {
  if (typeof AudioContext !== "function") { report(false); return undefined; }
  try {
    const audio = new AudioContext();
    const stop = () => { if (audio.state !== "closed") void audio.close().catch(() => undefined); };
    void audio.resume().then(() => {
      if (!isCurrent() || audio.state === "closed") { stop(); return; }
      const start = audio.currentTime;
      const notes = completion ? [[523.25, 0], [659.25, .085], [783.99, .17], [1046.5, .26]] as const
        : [[880, 0], [1318.51, .075]] as const;
      for (const [frequency, offset] of notes) {
        const note = audio.createOscillator();
        const volume = audio.createGain();
        const time = start + offset;
        note.frequency.value = frequency;
        volume.gain.setValueAtTime(0.001, time);
        volume.gain.exponentialRampToValueAtTime(0.12, time + 0.012);
        volume.gain.exponentialRampToValueAtTime(0.001, time + 0.22);
        note.connect(volume).connect(audio.destination);
        note.start(time);
        note.stop(time + 0.23);
        if (offset === notes.at(-1)?.[1]) note.onended = stop;
      }
      report(true);
    }).catch(() => { report(false); stop(); });
    return stop;
  } catch {
    report(false);
    return undefined;
  }
}

export function createEmulatorToastPlayback(sound: ToastSound, isCurrent: () => boolean, source?: AchievementToastSource) {
  const report = (played: boolean): void => {
    if (source !== undefined) recordSupportDiagnostic({ provider: source, operation: "toast-audio", surface: "steam-overlay",
      outcome: played ? "succeeded" : "failed", detail: played ? "playback-started" : "playback-blocked" });
  };
  let played = false;
  return (): (() => void) | undefined => {
    if (played || !isCurrent()) return undefined;
    played = true;
    if (sound === "chime" || sound === "completion-chime") return playBuiltInChime(isCurrent, sound === "completion-chime", report);
    if (typeof sound === "string") return undefined;
    if (typeof Audio !== "function") { report(false); return undefined; }
    const audio = new Audio(sound.audio);
    const timer = setTimeout(() => audio.pause(), emulatorToastDurationMs);
    void audio.play().then(() => report(true), () => report(false));
    return () => {
      clearTimeout(timer);
      audio.pause();
    };
  };
}

export function EmulatorToastHeading({ title, className, popup, css, layout, play }: {
  readonly title: string;
  readonly className?: string;
  readonly popup: string;
  readonly css: string;
  readonly layout: ReturnType<typeof getEmulatorToastLayout>;
  readonly play: () => (() => void) | undefined;
}) {
  const heading = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (!heading.current?.closest(popup)) return;
    const restore = placeEmulatorToast(layout.rules);
    const stop = play();
    return () => {
      stop?.();
      restore?.();
    };
  }, [layout, play, popup]);
  return <span ref={heading} className={className}><style>{css}
    {`${popup} { zoom: ${layout.scale}; }`}
  </style>{title}</span>;
}
