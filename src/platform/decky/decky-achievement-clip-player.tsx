import { DialogButton, Focusable, Navigation } from "@decky/ui";
import { useCallback, useLayoutEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import type { AchievementClip } from "./decky-achievement-clips";
import { findRecordingExport } from "./decky-steam-recording";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { nativeSteamText as t } from "./native-localization";

type ClipSource = { loader: unknown; fnGetManifest: (id: string) => string };
type ClipProvider = ComponentType<ClipSource & { mode: "Clips"; children: ReactNode }>;
interface ClipPlayback {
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
    ? <PlaybackSurface id={clip.id} provider={Provider} useSource={useSource} usePlayback={usePlayback}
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

function PlaybackSurface({ id, provider: Provider, useSource, usePlayback, onError, actions }: {
  readonly id: string;
  readonly provider: ClipProvider;
  readonly useSource: (id: string) => ClipSource;
  readonly usePlayback: () => ClipPlayback;
  readonly onError: () => void;
  readonly actions: ReactNode;
}): JSX.Element {
  return <Provider {...useSource(id)} mode="Clips">
    <RecordingVideo usePlayback={usePlayback} onError={onError} actions={actions} />
  </Provider>;
}

function RecordingVideo({ usePlayback, onError, actions }: {
  readonly usePlayback: () => ClipPlayback;
  readonly onError: () => void;
  readonly actions: ReactNode;
}): JSX.Element {
  const playback = usePlayback();
  const playButton = useRef<HTMLDivElement>(null);
  const attach = useCallback((video: HTMLVideoElement | null) => playback.SetVideoElement(video), [playback]);
  useLayoutEffect(() => requestDeckySteamGamepadFocusAfterMount(playButton.current), []);
  return <>
    <video ref={attach} aria-label={t("clipsPlay")} autoPlay playsInline onError={onError}
      style={{ display: "block", width: "min(100%, 68vh)", maxHeight: "38vh", marginInline: "auto",
        aspectRatio: "16 / 9", objectFit: "contain", background: "#000" }} />
    <ClipPlayerControls>
      <DialogButton ref={playButton} focusable preferredFocus onClick={() => playback.TogglePlayPause()}>{t("clipsPlaybackToggle")}</DialogButton>
      {actions}
    </ClipPlayerControls>
  </>;
}
