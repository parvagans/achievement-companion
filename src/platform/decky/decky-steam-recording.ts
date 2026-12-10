interface Response<T> {
  BSuccess(): boolean;
  Body(): { toObject(): T };
}

interface RecordingSegment {
  readonly start_offset_ms?: string;
  readonly duration_ms?: string;
}

export interface RecordingTimeline {
  readonly game_id?: string;
  readonly timeline_id?: string;
  readonly date_recorded?: number;
  readonly recordings?: readonly RecordingSegment[];
}

export interface RecordingClip {
  readonly clip_id: string;
  readonly game_id: string;
  readonly duration_ms?: string;
  readonly date_recorded?: number;
  readonly start_offset_ms?: string;
  readonly file_size?: string;
  readonly thumbnail_url?: string;
  readonly temporary?: boolean;
}

interface ClipPosition {
  readonly timeline_id: string;
  readonly offset_ms: string;
}

export interface ClipRange {
  readonly start: ClipPosition;
  readonly end: ClipPosition;
}

interface RecordingService {
  GetTimelinesForApp(args: { game_id: string }): Promise<Response<{ timelines?: RecordingTimeline[] }>>;
  GetClips(args: Record<string, never>): Promise<Response<{ clip?: RecordingClip[] }>>;
  SaveClip(args: ClipRange & { game_id: string; name: string; temporary: false; force_thumbnail: true }):
    Promise<Response<{ summary?: RecordingClip }>>;
  DeleteClip(args: { clip_id: string }): Promise<Response<unknown>>;
  ExportClip(args: { clip_id: string; export_mp4_path: string; use_unique_filename: true }):
    Promise<Response<{ result?: number }>>;
}

interface RecordingStore {
  GetClipSummary(id: string): RecordingClip | undefined;
  GetTimelineLoaderForGame(game: string): {
    loader: { GetTimelines(): readonly { metadata: RecordingTimeline }[] };
    release(): void;
  };
  SaveClip(game: string, source: undefined, name: string, start: ClipPosition, end: ClipPosition,
    temporary: false, thumbnail: true): Promise<{ clipSummary?: RecordingClip }>;
  DeleteClip(id: string): Promise<number>;
  ExportClip(id: string, path: string, settings: undefined, unique: true): Promise<number>;
}

export function findRecordingExport<T>(match: (value: unknown) => value is T): T | undefined {
  const member = (module: unknown): T | undefined => {
    if (match(module)) return module;
    if (typeof module !== "object" || module === null) return undefined;
    return Object.values(module).find(match);
  };
  const runtime = globalThis as { DFL?: { findModule?(match: (module: unknown) => boolean): unknown } };
  try { return member(runtime.DFL?.findModule?.(module => member(module) !== undefined)); } catch { return undefined; }
}

export function steamBackgroundRecordingIsOff(): boolean {
  const store = findRecordingExport((value): value is {
    clientSettings: { gamerecording_background_mode?: unknown };
  } => {
    const candidate = value as { clientSettings?: unknown; IsDeferred?: unknown; SetDeferred?: unknown } | undefined;
    return typeof candidate?.clientSettings === "object" && candidate.clientSettings !== null
      && typeof candidate.IsDeferred === "function" && typeof candidate.SetDeferred === "function";
  });
  return store?.clientSettings.gamerecording_background_mode === 0;
}

let service: RecordingService | undefined;
let store: RecordingStore | undefined;
function readService(): RecordingService | undefined {
  return service ??= findRecordingExport((value): value is RecordingService => {
    const api = value as Partial<RecordingService> | undefined;
    return typeof api?.GetTimelinesForApp === "function" && typeof api.GetClips === "function"
      && typeof api.SaveClip === "function" && typeof api.DeleteClip === "function" && typeof api.ExportClip === "function";
  });
}

function readStore(): RecordingStore | undefined {
  return store ??= findRecordingExport((value): value is RecordingStore => {
    const candidate = value as Partial<RecordingStore> | undefined;
    return typeof candidate?.GetTimelineLoaderForGame === "function" && typeof candidate.GetClipSummary === "function"
      && typeof candidate.SaveClip === "function" && typeof candidate.DeleteClip === "function" && typeof candidate.ExportClip === "function";
  });
}

export function recordingShortcutGameId(appId: number): string {
  return ((BigInt(appId >>> 0) << 32n) | 0x0200_0000n).toString();
}

export function recordingInteger(value: string | undefined): number {
  if (typeof value !== "string" || !/^\d+$/u.test(value)) return 0;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : 0;
}

export function recordingEventOffset(recordedAt: number | undefined, startOffset: string | undefined, eventAt: number): number | undefined {
  if (!Number.isSafeInteger(recordedAt) || !recordedAt || startOffset === undefined || !/^\d+$/u.test(startOffset)) return undefined;
  const offset = eventAt - recordedAt * 1_000 - Number(startOffset);
  return Number.isSafeInteger(offset) && offset >= 0 ? offset : undefined;
}

export function achievementRecordingRange(
  timelines: readonly RecordingTimeline[], gameId: string, unlockedAt: number,
  beforeMs: number, afterMs: number, allowShort: boolean,
): ClipRange | undefined {
  for (const { game_id, timeline_id, date_recorded, recordings } of timelines) {
    if (game_id !== gameId || !timeline_id || !date_recorded || !recordings) continue;
    const unlockOffset = unlockedAt - date_recorded * 1_000;
    for (const segment of recordings) {
      const start = recordingInteger(segment.start_offset_ms);
      const end = start + recordingInteger(segment.duration_ms);
      // Avoid joining across pauses, sessions or a gap in the captured video.
      if (unlockOffset < start || unlockOffset > end || (!allowShort && unlockOffset + afterMs > end)) continue;
      const clipStart = Math.max(start, unlockOffset - beforeMs);
      const clipEnd = Math.min(end, unlockOffset + afterMs);
      if (clipEnd - clipStart < 1_000) continue;
      return {
        start: { timeline_id, offset_ms: String(Math.floor(clipStart)) },
        end: { timeline_id, offset_ms: String(Math.floor(clipEnd)) },
      };
    }
  }
  return undefined;
}

export async function readSteamRecordingTimelines(gameId: string): Promise<readonly RecordingTimeline[]> {
  const active = readStore()?.GetTimelineLoaderForGame(gameId);
  let live: readonly RecordingTimeline[] = [];
  try {
    // Steam's service can leave the actively written timeline out of the RPC response.
    live = active?.loader.GetTimelines().map(record => record.metadata) ?? [];
  } finally { active?.release(); }
  const result = await readService()?.GetTimelinesForApp({ game_id: gameId });
  const saved = result?.BSuccess() ? result.Body().toObject().timelines ?? [] : [];
  return [...live, ...saved.filter(timeline => !live.some(item => item.timeline_id === timeline.timeline_id))];
}

export async function readSteamRecordingClips(): Promise<readonly RecordingClip[] | undefined> {
  const result = await readService()?.GetClips({});
  return result?.BSuccess() ? result.Body().toObject().clip ?? [] : undefined;
}

export async function saveSteamRecordingClip(gameId: string, name: string, range: ClipRange): Promise<RecordingClip | undefined> {
  const native = readStore();
  if (native !== undefined) return (await native.SaveClip(gameId, undefined, name, range.start, range.end, false, true)).clipSummary;
  const result = await readService()?.SaveClip({ ...range, game_id: gameId, name, temporary: false, force_thumbnail: true });
  return result?.BSuccess() ? result.Body().toObject().summary : undefined;
}

export async function deleteSteamRecordingClip(id: string): Promise<boolean> {
  const native = readStore();
  if (native?.GetClipSummary(id) !== undefined) return await native.DeleteClip(id) === 1;
  return await readService()?.DeleteClip({ clip_id: id }).then(result => result.BSuccess()) === true;
}

export async function exportSteamRecordingClip(id: string, path: string): Promise<boolean> {
  const native = readStore();
  if (native !== undefined) return await native.ExportClip(id, path, undefined, true) === 1;
  const result = await readService()?.ExportClip({ clip_id: id, export_mp4_path: path, use_unique_filename: true });
  return result?.BSuccess() === true && result.Body().toObject().result === 1;
}
