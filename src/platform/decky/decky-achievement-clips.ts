import { readDeckySettings } from "./decky-settings";
import {
  achievementRecordingRange, deleteSteamRecordingClip, exportSteamRecordingClip, readSteamRecordingClips,
  readSteamRecordingTimelines, recordingInteger, recordingShortcutGameId, saveSteamRecordingClip, type RecordingClip,
} from "./decky-steam-recording";
import { readDeckyStorageText, writeDeckyStorageTextPreservingExisting } from "./storage";

interface ClipEntry {
  readonly id: string;
  readonly gameId: string;
  readonly title: string;
  readonly game: string;
  readonly gamerscore: number;
  readonly unlockedAt: number;
  readonly achievementId: number;
  readonly bytes: number;
}

export interface AchievementClip extends ClipEntry {
  readonly durationMs: number;
  readonly thumbnail?: string;
}

interface XeniaClipEvent {
  readonly appId: number;
  readonly achievementId: number;
  readonly title: string;
  readonly game: string;
  readonly gamerscore: number;
  readonly unlockedAt: number;
  readonly completed: boolean;
}

export type ClipCaptureStatus = "no-recording" | "full" | "failed";
const statuses = new Map<string, ClipCaptureStatus>();
const activeCaptures = new Set<string>();
const maximumEntries = 2_000; // Bounds the local index even if Steam reports very small files.
let writeQueue: Promise<void> = Promise.resolve();

export function readAchievementClipViewer(): string | undefined {
  const runtime = globalThis as { friendStore?: { currentUserSteamID?: { ConvertTo64BitString?(): string } } };
  const viewer = runtime.friendStore?.currentUserSteamID?.ConvertTo64BitString?.();
  return viewer && /^\d{17}$/u.test(viewer) ? viewer : undefined;
}

export function readAchievementClipStatus(viewer: string): ClipCaptureStatus | undefined {
  return statuses.get(viewer);
}

function indexKey(viewer: string): string {
  return `achievement-companion.achievement-clips.v1:${viewer}`;
}

function isIndexEntry(value: unknown): value is ClipEntry {
  const entry = value as Partial<ClipEntry> | null;
  return typeof entry?.id === "string" && entry.id.length > 0 && entry.id.length <= 160
    && typeof entry.gameId === "string" && /^\d{1,20}$/u.test(entry.gameId)
    && typeof entry.title === "string" && typeof entry.game === "string"
    && Number.isSafeInteger(entry.gamerscore) && Number.isSafeInteger(entry.unlockedAt)
    && Number.isSafeInteger(entry.achievementId) && Number.isSafeInteger(entry.bytes) && entry.bytes! > 0;
}

function readIndex(viewer: string): readonly ClipEntry[] {
  try {
    const data: unknown = JSON.parse(readDeckyStorageText(indexKey(viewer)) ?? "[]");
    return Array.isArray(data) ? data.filter(isIndexEntry).slice(0, maximumEntries) : [];
  } catch { return []; }
}

function writeIndex(viewer: string, rows: readonly ClipEntry[]): boolean {
  return writeDeckyStorageTextPreservingExisting(indexKey(viewer), JSON.stringify(rows));
}

function liveRows(viewer: string, steamClips: readonly RecordingClip[]): readonly ClipEntry[] {
  const present = new Map(steamClips.map(clip => [clip.clip_id, clip.game_id]));
  return readIndex(viewer).filter(row => present.get(row.id) === row.gameId);
}

function localThumbnail(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && url.hostname === "steamloopback.host") return url.href;
  } catch { /* Missing or unusable thumbnail. */ }
  return undefined;
}

export async function listAchievementClips(viewer: string): Promise<readonly AchievementClip[] | undefined> {
  if (viewer !== readAchievementClipViewer()) return undefined;
  const clips = await readSteamRecordingClips();
  if (clips === undefined || viewer !== readAchievementClipViewer()) return undefined;
  const byId = new Map(clips.map(clip => [clip.clip_id, clip]));
  return liveRows(viewer, clips).map(row => {
    const native = byId.get(row.id)!;
    const thumbnail = localThumbnail(native.thumbnail_url);
    return { ...row, durationMs: recordingInteger(native.duration_ms), ...(thumbnail === undefined ? {} : { thumbnail }) };
  }).sort((a, b) => b.unlockedAt - a.unlockedAt);
}

function serializeClipWrite<T>(run: () => Promise<T>): Promise<T> {
  const result = writeQueue.then(run);
  writeQueue = result.then(() => undefined, () => undefined);
  return result;
}

export function deleteAchievementClip(viewer: string, id: string): Promise<boolean> {
  return serializeClipWrite(async () => {
    if (viewer !== readAchievementClipViewer() || !readIndex(viewer).some(row => row.id === id)) return false;
    if (!await deleteSteamRecordingClip(id)) return false;
    writeIndex(viewer, readIndex(viewer).filter(row => row.id !== id));
    if (statuses.get(viewer) === "full") statuses.delete(viewer);
    return true;
  });
}

export function exportAchievementClip(viewer: string, id: string, directory: string): Promise<boolean> {
  const row = readIndex(viewer).find(entry => entry.id === id);
  if (viewer !== readAchievementClipViewer() || row === undefined || !directory.startsWith("/") || directory.includes("\0")) {
    return Promise.resolve(false);
  }
  const name = `${row.game} - ${row.title}`.replace(/[\x00-\x1f<>:"/\\|?*]+/gu, " ").trim().slice(0, 100) || "Achievement";
  return exportSteamRecordingClip(id, `${directory.replace(/\/+$/u, "")}/${name}.mp4`);
}

function wait(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export function captureXeniaAchievementClip(viewer: string, event: XeniaClipEvent): void {
  const { mode, beforeSeconds, afterSeconds } = readDeckySettings().achievementClips;
  if (viewer !== readAchievementClipViewer() || mode === "off" || (mode === "completion" && !event.completed)) return;
  const gameId = recordingShortcutGameId(event.appId);
  const key = `${viewer}:${gameId}:${event.achievementId}:${event.unlockedAt}`;
  if (activeCaptures.has(key)) return;
  activeCaptures.add(key);

  const stillEnabled = () => {
    const currentMode = readDeckySettings().achievementClips.mode;
    return viewer === readAchievementClipViewer() && (currentMode === "all" || (currentMode === "completion" && event.completed));
  };
  async function capture(): Promise<void> {
    const afterMs = afterSeconds * 1_000;
    // Let Steam finish writing the tail of the clip before asking for the saved range.
    await wait(Math.max(0, event.unlockedAt + afterMs - Date.now()));
    let range;
    for (let attempt = 0; attempt < 4 && stillEnabled(); attempt++) {
      range = achievementRecordingRange(await readSteamRecordingTimelines(gameId), gameId, event.unlockedAt,
        beforeSeconds * 1_000, afterMs, attempt === 3);
      if (range !== undefined || attempt === 3) break;
      await wait(1_500);
    }
    if (!stillEnabled()) return;
    if (range === undefined) { statuses.set(viewer, "no-recording"); return; }
    const clipRange = range;
    await serializeClipWrite(async () => {
      const clips = await readSteamRecordingClips();
      if (!stillEnabled()) return;
      if (clips === undefined) { statuses.set(viewer, "failed"); return; }
      const rows = liveRows(viewer, clips);
      if (rows.some(row => row.gameId === gameId && row.achievementId === event.achievementId
        && row.unlockedAt === event.unlockedAt)) return;
      const limit = readDeckySettings().achievementClips.storageMb * 1_048_576;
      const used = rows.reduce((bytes, row) => bytes + row.bytes, 0);
      if (used >= limit || rows.length >= maximumEntries) { statuses.set(viewer, "full"); return; }
      const saved = await saveSteamRecordingClip(gameId, event.title, clipRange);
      if (!saved?.clip_id || saved.game_id !== gameId) { statuses.set(viewer, "failed"); return; }
      if (viewer !== readAchievementClipViewer()) return;
      const size = recordingInteger(saved.file_size);
      // Some clients omit the size until later. Reserve space at 64 Mbit/s when it is unknown.
      const duration = Number(clipRange.end.offset_ms) - Number(clipRange.start.offset_ms);
      const bytes = size > 0 ? size : duration * 8_000;
      if (used + bytes > limit) {
        await deleteSteamRecordingClip(saved.clip_id);
        statuses.set(viewer, "full");
        return;
      }
      const row = { ...event, id: saved.clip_id, gameId, bytes };
      if (!writeIndex(viewer, [row, ...rows])) {
        await deleteSteamRecordingClip(saved.clip_id);
        statuses.set(viewer, "failed");
        return;
      }
      statuses.delete(viewer);
    });
  }
  void capture().catch(() => { if (stillEnabled()) statuses.set(viewer, "failed"); })
    .finally(() => activeCaptures.delete(key));
}
