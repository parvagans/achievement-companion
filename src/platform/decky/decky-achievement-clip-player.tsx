import { DialogButton, Focusable, Navigation } from "@decky/ui";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentType, type ReactNode, type SyntheticEvent } from "react";
import type { AchievementClip } from "./decky-achievement-clips";
import { achievementClipToastWindow, readAchievementClipPlaybackTime, renderAchievementClipToast, replayToastBottomFraction,
  type ClipPlaybackClock } from "./decky-achievement-clip-toast";
import { findRecordingExport } from "./decky-steam-recording";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { nativeSteamText as t } from "./native-localization";

type ClipSource = { loader: unknown; fnGetManifest: (id: string) => string };
type ClipProvider = ComponentType<ClipSource & { mode: "Clips"; children: ReactNode }>;
interface ClipPlayback extends ClipPlaybackClock {
  SetVideoElement(video: HTMLVideoElement | null): void;
  TogglePlayPause(): void;
}

function isFunctionWithSource(value: unknown, ...terms: readonly string[]): boolean {
  if (typeof value !== "function") return false;
  const source = Function.prototype.toString.call(value);
  return terms.every(term => source.includes(term));
}

export function DeckyAchievementClipPlayer({ clip, close, back, actions }: {
  readonly clip: AchievementClip;
  readonly close: () => void;
  readonly back: () => void;
  readonly actions: ReactNode;
}): JSX.Element {
  const [steam] = useState(() => ({
    useSource: findRecordingExport((value): value is (id: string) => ClipSource =>
      isFunctionWithSource(value, "steamloopback.host/gamerecordings/clips/", "session.mpd", "fnGetManifest")),
    Provider: findRecordingExport((value): value is ClipProvider =>
      isFunctionWithSource(value, "fnGetManifest", "clipSummaries", "timelinePlaybackCoordinator")),
    usePlayback: findRecordingExport((value): value is () => ClipPlayback =>
      isFunctionWithSource(value, "useContext", ").timelinePlaybackCoordinator") && String(value).length < 150),
  }));
  const [failed, setFailed] = useState(false);
  function openNativePlayback(): void {
    close();
    Navigation.Navigate(`/media/item/clip/${encodeURIComponent(clip.id)}`);
    Navigation.CloseSideMenus();
  }
  const { Provider, useSource, usePlayback } = steam;
  const buttons = <>
    <DialogButton focusable onClick={back}>{t("clipsBack")}</DialogButton>
    {actions}
  </>;
  return Provider && useSource && usePlayback && !failed
    ? <PlaybackSurface key={clip.id} clip={clip} provider={Provider} useSource={useSource} usePlayback={usePlayback}
      onError={() => setFailed(true)} actions={buttons} />
    : <ClipPlayerControls>
      <DialogButton focusable onClick={openNativePlayback}>{t("clipsOpenMedia")}</DialogButton>
      {buttons}
    </ClipPlayerControls>;
}

function ClipPlayerControls({ children }: { readonly children: ReactNode }): JSX.Element {
  return <Focusable flow-children="grid" data-ac-clip-player-controls>
    <style>{`
      [data-ac-clip-player-controls] {
        display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-top: 10px;
      }
      [data-ac-clip-player-controls] > button {
        box-sizing: border-box; width: 100% !important; min-width: 0 !important; max-width: 100%;
        min-height: 36px; margin: 0 !important;
        padding: 5px 8px; white-space: normal; overflow-wrap: anywhere; font-size: .85em;
      }
    `}</style>
    {children}
  </Focusable>;
}

function PlaybackSurface({ clip, provider: Provider, useSource, usePlayback, onError, actions }: {
  readonly clip: AchievementClip;
  readonly provider: ClipProvider;
  readonly useSource: (id: string) => ClipSource;
  readonly usePlayback: () => ClipPlayback;
  readonly onError: () => void;
  readonly actions: ReactNode;
}): JSX.Element {
  return <Provider {...useSource(clip.id)} mode="Clips">
    <RecordingVideo clip={clip} usePlayback={usePlayback} onError={onError} actions={actions} />
  </Provider>;
}

function RecordingVideo({ clip, usePlayback, onError, actions }: {
  readonly clip: AchievementClip;
  readonly usePlayback: () => ClipPlayback;
  readonly onError: () => void;
  readonly actions: ReactNode;
}): JSX.Element {
  const playback = usePlayback();
  const playButton = useRef<HTMLDivElement>(null);
  const attach = useCallback((video: HTMLVideoElement | null) => playback.SetVideoElement(video), [playback]);
  const [aspectRatio, setAspectRatio] = useState(16 / 9);
  const [toastPoster, setToastPoster] = useState<Awaited<ReturnType<typeof renderAchievementClipToast>>>();
  const [showToast, setShowToast] = useState(false);
  const toast = achievementClipToastWindow(clip);
  useLayoutEffect(() => requestDeckySteamGamepadFocusAfterMount(playButton.current), []);
  useEffect(() => {
    if (achievementClipToastWindow(clip) === undefined) return;
    let active = true;
    void renderAchievementClipToast(clip).then(poster => { if (active) setToastPoster(poster); }).catch(() => undefined);
    return () => { active = false; };
  }, [clip]);
  function syncToast({ currentTarget }: SyntheticEvent<HTMLVideoElement>): void {
    if (currentTarget.seeking || currentTarget.ended || toast === undefined) {
      setShowToast(false);
      return;
    }
    const timeMs = readAchievementClipPlaybackTime(playback, currentTarget.currentTime);
    setShowToast(timeMs !== undefined && timeMs >= toast.startMs && timeMs < toast.endMs);
  }
  return <>
    <div style={{ position: "relative", marginInline: "auto", width: `min(100%, 68vh, ${38 * aspectRatio}vh)` }}>
      <video ref={attach} aria-label={t("clipsPlay")} autoPlay playsInline onError={onError}
        onLoadedMetadata={({ currentTarget }) => {
          if (currentTarget.videoWidth > 0 && currentTarget.videoHeight > 0) setAspectRatio(currentTarget.videoWidth / currentTarget.videoHeight);
        }}
        onTimeUpdate={syncToast} onSeeking={syncToast} onSeeked={syncToast} onEnded={syncToast}
        style={{ display: "block", width: "100%", aspectRatio, objectFit: "contain", background: "#000" }} />
      {showToast && toastPoster && <img src={toastPoster.png} alt={clip.title} data-ac-clip-unlock-toast
        style={{ position: "absolute", insetInlineStart: "50%", transform: "translateX(-50%)",
          insetBlockEnd: `${replayToastBottomFraction * 100}%`, width: `${toastPoster.widthFraction * 100}%`, pointerEvents: "none" }} />}
    </div>
    <ClipPlayerControls>
      <DialogButton ref={playButton} focusable preferredFocus onClick={() => playback.TogglePlayPause()}>{t("clipsPlaybackToggle")}</DialogButton>
      {actions}
    </ClipPlayerControls>
  </>;
}
