import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS, normalizeAchievementCompanionSettings } from "../src/core/settings";
import { loadLocalComponent } from "./helpers/render-decky-component";

const platform = "src/platform/decky/";
const { achievementRecordingRange, recordingShortcutGameId, steamBackgroundRecordingIsOff } = loadLocalComponent(
  platform + "decky-steam-recording.ts",
).exports;
const gameId = "17889701422635679744";
const start = 1_796_708_400_000;
const timeline = {
  game_id: gameId, timeline_id: "timeline-1", date_recorded: start / 1_000,
  recordings: [{ start_offset_ms: "10000", duration_ms: "55000" }],
};
const clipToast = loadLocalComponent(platform + "decky-achievement-clip-toast.ts", {
  "./assets/achievement-badge/xbox-360-toast-sphere.png": "test-sphere.png",
}).exports;

test("the clip toast follows the saved playback clock and is clipped to the available post-roll", () => {
  const clip = { title: "Achievement", gamerscore: 15, durationMs: 15_000, toastAtMs: 10_000 };
  assert.deepEqual(clipToast.achievementClipToastWindow(clip), { startMs: 10_000, endMs: 14_200 });
  assert.deepEqual(clipToast.achievementClipToastWindow({ ...clip, durationMs: 12_000 }), { startMs: 10_000, endMs: 12_000 });
  assert.equal(clipToast.achievementClipToastWindow({ ...clip, toastAtMs: 15_000 }), undefined);
  assert.equal(clipToast.achievementClipToastWindow({ ...clip, toastAtMs: undefined }), undefined);
  assert.equal(clipToast.achievementClipToastWindow({ ...clip, replayToast: false }), undefined);
});

test("the clip player's coordinator resolves native media timestamps against the saved clip", () => {
  const clock = {
    GetCurrentPlaybackGlobalMS: () => ({ nGlobalOffsetMS: 11_818 }),
    GetGlobalMSPlaytime: () => ({ valMS: 11_000 }),
  };
  assert.equal(clipToast.readAchievementClipPlaybackTime(clock, 180.276), 11_818);
  assert.equal(clipToast.readAchievementClipPlaybackTime({ ...clock, GetCurrentPlaybackGlobalMS: () => null }, 180.276), 11_000);
  assert.equal(clipToast.readAchievementClipPlaybackTime({ GetCurrentPlaybackGlobalMS: () => null }, 180.276), undefined);
  assert.equal(clipToast.readAchievementClipPlaybackTime({}, 11.818), 11_818);
});

test("the recording warning distinguishes Steam's Off setting from an unknown setting", t => {
  const runtime = globalThis as { DFL?: unknown };
  const old = runtime.DFL;
  t.after(() => { if (old === undefined) delete runtime.DFL; else runtime.DFL = old; });
  const clientSettings: { gamerecording_background_mode?: number } = {};
  const store = { clientSettings, IsDeferred() {}, SetDeferred() {} };
  runtime.DFL = { findModule: (match: (module: unknown) => boolean) => match({ store }) ? { store } : undefined };
  assert.equal(steamBackgroundRecordingIsOff(), false);
  clientSettings.gamerecording_background_mode = 0;
  assert.equal(steamBackgroundRecordingIsOff(), true);
  clientSettings.gamerecording_background_mode = 1;
  assert.equal(steamBackgroundRecordingIsOff(), false);
});

test("Xbox 360 clips start off and preserve validated timing and storage choices", () => {
  const defaults = DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS.achievementClips;
  assert.deepEqual(defaults, { mode: "off", beforeSeconds: 20, afterSeconds: 5, storageMb: 1024 });
  const selection = { mode: "completion", beforeSeconds: 45, afterSeconds: 0, storageMb: 512 };
  assert.deepEqual(normalizeAchievementCompanionSettings({ achievementClips: selection }).achievementClips, selection);
  assert.deepEqual(normalizeAchievementCompanionSettings({
    achievementClips: { mode: "other", beforeSeconds: 0, afterSeconds: -5, storageMb: Infinity },
  }).achievementClips, defaults);
});

test("clips contain the moment of unlock and the requested pre-roll and post-roll", () => {
  assert.equal(recordingShortcutGameId(4165270697), gameId);
  assert.deepEqual(achievementRecordingRange([timeline], gameId, start + 40_000, 20_000, 5_000, false), {
    start: { timeline_id: "timeline-1", offset_ms: "20000" },
    end: { timeline_id: "timeline-1", offset_ms: "45000" },
  });
  assert.equal(achievementRecordingRange([timeline], gameId, start + 62_000, 20_000, 5_000, false), undefined);
  assert.deepEqual(achievementRecordingRange([timeline], gameId, start + 62_000, 20_000, 5_000, true), {
    start: { timeline_id: "timeline-1", offset_ms: "42000" },
    end: { timeline_id: "timeline-1", offset_ms: "65000" },
  });
});

test("a gap, different shortcut or stale background recording is never captured", () => {
  const paused = {
    ...timeline, recordings: [
      { start_offset_ms: "5000", duration_ms: "21000" },
      { start_offset_ms: "34000", duration_ms: "15000" },
    ],
  };
  assert.equal(achievementRecordingRange([paused], gameId, start + 31_000, 20_000, 5_000, true), undefined);
  assert.equal(achievementRecordingRange([timeline], "2", start + 31_000, 20_000, 5_000, true), undefined);
  assert.equal(achievementRecordingRange([timeline], gameId, start - 1_000, 20_000, 5_000, true), undefined);
});

test("the unlock observer dispatches clips immediately even when no toast is selected", async () => {
  const source = "a".repeat(64);
  const row = { id: 27, title: "Test", unlocked: false };
  let samples = 0;
  let finish: (value: unknown) => void = () => undefined;
  const received = new Promise(resolve => { finish = resolve; });
  const { startEmulatorAchievementToasts, selectFullSetUnlock } = loadLocalComponent(
    platform + "providers/emulator-achievement-toast.ts",
    { "../decky-diagnostic-logger": { deckyDiagnosticLogger: { record: () => undefined } } },
  ).exports;
  const stop = startEmulatorAchievementToasts({
    appId: 4165270697, currentViewer: () => "76561198000000000", allowFirstSnapshot: false,
    providerId: "xenia", readRow: () => true, selectCompletion: selectFullSetUnlock,
    load: async () => ({ status: "ready", source, achievements: [{ ...row, unlocked: samples++ > 0 }] }),
    onUnlock: (unlock: unknown, viewer: string, completed: boolean) => finish({ unlock, viewer, completed }),
  });
  let timer: ReturnType<typeof setTimeout>;
  try {
    const deadline = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("No unlock received")), 3_000); });
    assert.deepEqual(await Promise.race([received, deadline]), {
      unlock: { ...row, unlocked: true }, viewer: "76561198000000000", completed: true,
    });
  } finally { stop(); clearTimeout(timer!); }
});

test("completion-only capture saves and indexes one native replay for the owning account", async () => {
  const viewer = "76561198000000000";
  const index = new Map<string, string>();
  const native: { clip_id: string; game_id: string; duration_ms: string; file_size: string; date_recorded: number; start_offset_ms: string }[] = [];
  const requests: string[] = [];
  let written: () => void = () => undefined;
  const saved = new Promise<void>(resolve => { written = resolve; });
  const deps = {
    "./decky-achievement-clip-toast": clipToast,
    "./decky-settings": { readDeckySettings: () => ({
      achievementClips: { mode: "completion", beforeSeconds: 20, afterSeconds: 0, storageMb: 512 },
    }) },
    "./decky-steam-recording": {
      ...loadLocalComponent(platform + "decky-steam-recording.ts").exports,
      readSteamRecordingTimelines: async () => [{ ...timeline, recordings: [
        { start_offset_ms: "0", duration_ms: "30000" },
      ] }],
      readSteamRecordingClips: async () => native,
      saveSteamRecordingClip: async (id: string, title: string) => {
        requests.push(title);
        const row = { clip_id: "native-id", game_id: id, duration_ms: "20000", file_size: "1024",
          date_recorded: start / 1000 + 4, start_offset_ms: "4000" };
        native.push(row);
        return row;
      },
    },
    "./storage": {
      readDeckyStorageText: (key: string) => index.get(key),
      writeDeckyStorageTextPreservingExisting: (key: string, text: string) => { index.set(key, text); written(); return true; },
    },
  };
  const { captureXeniaAchievementClip, listAchievementClips } =
    loadLocalComponent(platform + "decky-achievement-clips.ts", deps).exports;
  const runtime = globalThis as Record<string, unknown>;
  const original = runtime["friendStore"];
  runtime["friendStore"] = { currentUserSteamID: { ConvertTo64BitString: () => viewer } };
  let timer: ReturnType<typeof setTimeout>;
  try {
    const event = { appId: 4165270697, title: "Test unlock", game: "Test game", gamerscore: 10,
      achievementId: 42, unlockedAt: start + 24_000, completed: true };
    captureXeniaAchievementClip(viewer, { ...event, achievementId: 13, title: "Regular unlock", completed: false });
    captureXeniaAchievementClip(viewer, event);
    captureXeniaAchievementClip(viewer, event);
    const deadline = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Clip was not indexed")), 1_000); });
    await Promise.race([saved, deadline]);
    assert.deepEqual(requests, ["Test unlock"]);
    const clip = (await listAchievementClips(viewer))?.[0];
    assert.equal(clip?.durationMs, 20_000);
    assert.equal(clip?.toastAtMs, 20_000);
    // Older rows used Steam's clip-start time and didn't persist an offset.
    const indexId = `achievement-companion.achievement-clips.v1:${viewer}`;
    index.set(indexId, JSON.stringify([{ ...clip, toastAtMs: undefined, unlockedAt: start + 14_000 }]));
    assert.equal((await listAchievementClips(viewer))?.[0]?.toastAtMs, 10_000);
    assert.equal(await listAchievementClips("76561198000000001"), undefined);
  } finally { runtime["friendStore"] = original; clearTimeout(timer!); }
});
