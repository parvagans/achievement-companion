import { nativeRetroAchievementsBadgeImage } from "./decky-native-steam-achievement-conversion";
import type { NativeHiddenRowPresentation } from "./decky-native-hidden-achievement-data";
import type { NativeSteamAchievement, NativeSteamAchievements } from "./decky-native-steam-achievement-types";

type QueryKey = readonly ["achievements", number, string, ...string[]];
type ExactQuery = { readonly queryKey: QueryKey; readonly exact: true };

type QueryEntry = { queryKey: QueryKey; value: unknown; installed?: unknown };
type AchievementSchema = { groups: readonly { achievements: readonly {
  api_name: string; hidden: boolean; name: string; description: string;
}[] }[] };

function isAchievementSchemaEntry(entry: QueryEntry): boolean {
  return entry.queryKey[2] === "schema" || entry.queryKey[2] === "schema_v2";
}

interface QueryEvent {
  readonly type: string;
  readonly query?: { readonly queryKey: readonly unknown[] };
  readonly action?: { readonly type: string; readonly manual?: boolean };
}

interface QueryClient {
  getQueryData(key: QueryKey): unknown;
  setQueryData(key: QueryKey, value: unknown): unknown;
  cancelQueries(filter: ExactQuery): Promise<void>;
  resetQueries(filter: ExactQuery): Promise<void>;
  getQueryCache(): { subscribe(listener: (event: QueryEvent) => void): () => void };
}

export type NativeSteamAchievementProgressSource = Pick<QueryClient, "getQueryData" | "getQueryCache">;

/** Steam can mount either achievements view before its cache module is discoverable. */
export function observeLateNativeSteamAchievementQueryClient(
  readClient: () => NativeSteamAchievementProgressSource | undefined,
  onReady: (client: NativeSteamAchievementProgressSource) => void,
): () => void {
  const delays = [100, 200, 400, 800, 1_600, 2_000];
  let attempt = 0;
  let timer: ReturnType<typeof setTimeout>;
  function retry(): void {
    const client = readClient();
    if (client !== undefined) {
      onReady(client);
      return;
    }
    const delay = delays[++attempt];
    if (delay !== undefined) timer = setTimeout(retry, delay);
  }
  timer = setTimeout(retry, delays[0]);
  return () => clearTimeout(timer);
}

export function isNativeSteamAchievementQueryKey(key: readonly unknown[] | undefined, appId: number, viewer: string): boolean {
  if (key?.[0] !== "achievements" || key[1] !== appId) return false;
  switch (key[2]) {
    case "schema":
    case "schema_v2":
    case "globalpercentages":
      return key.length === 3;
    case "user_achievements":
    case "local_user_achievements":
      return key.length === 4 && key[3] === viewer;
    default:
      return false;
  }
}

export function readNativeSteamAchievementSchema(client: NativeSteamAchievementProgressSource | undefined, appId: number): unknown {
  type Schema = { appid?: unknown; groups?: readonly { achievements?: unknown }[] };
  const hasRows = (schema: Schema | undefined) => Array.isArray(schema?.groups)
    && schema.groups.some(group => Array.isArray(group?.achievements) && group.achievements.length > 0);
  const versioned = client?.getQueryData(["achievements", appId, "schema_v2"]) as Schema | undefined;
  if (versioned?.appid === appId && hasRows(versioned)) return versioned;
  const legacy = client?.getQueryData(["achievements", appId, "schema"]) as Schema | undefined;
  const legacyMatches = legacy?.appid === undefined || legacy.appid === appId;
  if (legacyMatches && hasRows(legacy)) return legacy;
  if (versioned?.appid === appId && Array.isArray(versioned.groups)) return versioned;
  return legacyMatches && Array.isArray(legacy?.groups) ? legacy : undefined;
}

interface SteamUserAchievementProgress {
  readonly appid?: number;
  readonly steamid?: string;
  readonly achievements?: Readonly<Record<string, { readonly unlocked?: boolean }>>;
  readonly groups?: Readonly<Record<string, {
    readonly is_completed?: boolean;
    readonly time_completed?: number | undefined;
  }>>;
}

const mergedSteamUserProgress = new WeakMap<SteamUserAchievementProgress, WeakMap<SteamUserAchievementProgress, SteamUserAchievementProgress>>();

function isProgressRecord(value: unknown): value is object {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function readNativeSteamAchievementProgress(
  client: NativeSteamAchievementProgressSource | undefined, appId: number, viewer: string,
): unknown {
  const cachedRemote = client?.getQueryData(["achievements", appId, "user_achievements", viewer]) as SteamUserAchievementProgress | undefined;
  const remote = isProgressRecord(cachedRemote) && (cachedRemote.appid === undefined || cachedRemote.appid === appId)
    && (cachedRemote.steamid === undefined || cachedRemote.steamid === viewer) ? cachedRemote : undefined;
  const local = client?.getQueryData(["achievements", appId, "local_user_achievements", viewer]) as SteamUserAchievementProgress | undefined;
  if (local?.appid !== appId || local.steamid !== viewer
    || (!isProgressRecord(local.achievements) && !isProgressRecord(local.groups))) return remote;
  if (remote === undefined || remote === local) return local;

  // Match Steam's merge without producing a new snapshot on every React read.
  let localSnapshots = mergedSteamUserProgress.get(remote);
  if (localSnapshots === undefined) {
    localSnapshots = new WeakMap();
    mergedSteamUserProgress.set(remote, localSnapshots);
  }
  const cached = localSnapshots.get(local);
  if (cached !== undefined) return cached;
  const achievements = { ...remote.achievements };
  for (const [id, row] of Object.entries(isProgressRecord(local.achievements) ? local.achievements : {})) {
    if (achievements[id]?.unlocked !== true) achievements[id] = row;
  }
  const groups = { ...remote.groups };
  for (const [id, group] of Object.entries(isProgressRecord(local.groups) ? local.groups : {})) {
    const remoteGroup = groups[id];
    groups[id] = { ...group, is_completed: Boolean(remoteGroup?.is_completed || group.is_completed),
      time_completed: remoteGroup?.time_completed ?? group.time_completed };
  }
  const merged = { ...remote, achievements, groups };
  localSnapshots.set(local, merged);
  return merged;
}

export function readNativeSteamSpoilerNames(schema: unknown, progress: unknown): readonly string[] {
  type Group = { id: number; archived?: boolean; developeronly?: boolean; achievements?: readonly {
    api_name?: string; internal_key?: number; hidden?: boolean; archived?: boolean;
  }[] };
  const groups = (schema as { groups?: readonly Group[] } | undefined)?.groups;
  const state = progress as { achievements?: Readonly<Record<number, { unlocked?: boolean }>>;
    groups?: Readonly<Record<number, { is_achievable?: boolean }>> } | undefined;
  if (!Array.isArray(groups) || state?.achievements == null || typeof state.achievements !== "object") return [];
  const names = new Set<string>();
  for (const group of groups as readonly Group[]) {
    if (group?.archived || group?.developeronly || !Array.isArray(group?.achievements)
      || state.groups?.[group.id]?.is_achievable === false) continue;
    for (const row of group.achievements as NonNullable<Group["achievements"]>) {
      if (row?.hidden === true && !row.archived && typeof row.api_name === "string" && row.api_name.length > 0
        && typeof row.internal_key === "number" && state.achievements[row.internal_key]?.unlocked !== true) names.add(row.api_name);
    }
  }
  return [...names];
}

export function isSteamAchievementQueryClient(value: unknown): value is QueryClient {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<QueryClient>;
  return typeof candidate.getQueryData === "function" && typeof candidate.setQueryData === "function"
    && typeof candidate.cancelQueries === "function" && typeof candidate.resetQueries === "function"
    && typeof candidate.getQueryCache === "function" && typeof candidate.getQueryCache()?.subscribe === "function";
}

export interface NativeAchievementSchemaTarget {
  readonly key: number;
  readonly group: number;
  readonly name: string;
  readonly description: string;
  readonly hidden: boolean;
}

export function readNativeAchievementSchemaTarget(client: QueryClient, appId: number, targetId: string): NativeAchievementSchemaTarget | undefined {
  const schema = readNativeSteamAchievementSchema(client, appId) as
    { appid?: unknown; groups?: { id?: unknown; achievements?: Record<string, unknown>[] }[] } | undefined;
  if (schema?.appid !== appId || !Array.isArray(schema.groups)) return undefined;
  for (const group of schema.groups) {
    if (typeof group?.id !== "number" || !Array.isArray(group.achievements)) continue;
    const row = group.achievements.find(achievement => achievement?.["api_name"] === targetId);
    if (typeof row?.["internal_key"] !== "number" || !Number.isSafeInteger(row["internal_key"])) continue;
    return { key: row["internal_key"], group: group.id, name: String(row["name"] ?? ""),
      description: String(row["description"] ?? ""), hidden: row["hidden"] === true };
  }
  return undefined;
}

export interface NativeSteamAchievementSet {
  readonly id: number;
  readonly name: string;
  readonly model: NativeSteamAchievements;
}

export interface NativeSteamAchievementQueryAdapter {
  readonly key: (row: NativeSteamAchievement, groupId?: number) => number | undefined;
  readonly achievedIcon: (row: NativeSteamAchievement) => string;
  readonly unachievedIcon: (row: NativeSteamAchievement) => string;
  readonly includeGlobalPercentages: boolean | "when-present";
}

const retroAchievementsQueryAdapter: NativeSteamAchievementQueryAdapter = {
  key: (row) => /^ra:[1-9]\d*$/u.test(row.strID) ? Number(row.strID.slice(3)) : undefined,
  achievedIcon: (row) => nativeRetroAchievementsBadgeImage(row.strImage, true),
  unachievedIcon: (row) => nativeRetroAchievementsBadgeImage(row.strImage, false),
  includeGlobalPercentages: true,
};

export function buildAchievementQueries(
  appId: number,
  viewer: string,
  model: NativeSteamAchievements,
  subsets: readonly NativeSteamAchievementSet[] = [],
  adapter = retroAchievementsQueryAdapter,
  language = "english",
) {
  const sets = [{ id: 0, model }, ...subsets];
  const rows = sets.flatMap(({ id, model }) =>
    [...model.vecHighlight, ...model.vecAchievedHidden, ...model.vecUnachieved].map(row => ({ row, groupId: id })));
  const keys = rows.map(({ row, groupId }) => adapter.key(row, groupId));
  if (keys.some((key) => key === undefined || !Number.isSafeInteger(key) || key < 1)
    || new Set(keys).size !== rows.length) return undefined;

  const achievements = rows.map(({ row, groupId }, index) => ({
    internal_key: keys[index], api_name: row.strID, name: row.strName, description: row.strDescription,
    hidden: row.bHidden, archived: false, groupid: groupId,
    icon_achieved: adapter.achievedIcon(row),
    icon_unachieved: adapter.unachievedIcon(row),
  }));
  const progress = Object.fromEntries(rows.map(({ row }, index) => [keys[index], {
    internal_key: keys[index], unlocked: row.bAchieved, unlock_time: row.rtUnlocked,
  }]));

  const percentages = adapter.includeGlobalPercentages === false ? {} : Object.fromEntries(rows.flatMap(({ row }, index) =>
    row.flAchieved === undefined ? [] : [[keys[index], row.flAchieved]]));
  const includeGlobalPercentages = adapter.includeGlobalPercentages === true
    || (adapter.includeGlobalPercentages === "when-present" && Object.keys(percentages).length > 0);
  const schema = {
    appid: appId,
    groups: sets.map((set, index) => ({
      id: set.id, order: index - 1, archived: false, developeronly: false, ispublic: true, dlcappid: 0,
      ...("name" in set ? { name: set.name } : {}),
      achievements: achievements.filter(row => row.groupid === set.id),
    })),
    schema_hash: 0, schema_version: 0,
  };
  const entries: QueryEntry[] = [
    { queryKey: ["achievements", appId, "schema"], value: schema },
    { queryKey: ["achievements", appId, "schema_v2"], value: { ...schema, language } },
    ...(includeGlobalPercentages ? [{
      queryKey: ["achievements", appId, "globalpercentages"] as const,
      value: { percentages },
    }] : []),
    { queryKey: ["achievements", appId, "user_achievements", viewer], value: {
      appid: appId, steamid: viewer, achievements: progress,
      groups: Object.fromEntries(sets.map(({ id, model }) => [id, {
        groupid: id, is_achievable: true, completed_achievements: model.nAchieved, is_completed: model.nAchieved === model.nTotal,
      }])),
      schema_hash: 0,
    } },
  ];
  return entries;
}

/** Presents verified shortcut progress to Steam's current achievement queries for one open shortcut. */
export function createSteamAchievementQueryProjection() {
  let current: { client: QueryClient; appId: number; viewer: string; entries: QueryEntry[];
    sourceRows: ReadonlyMap<string, NativeSteamAchievement>; unsubscribe?: () => void } | undefined;
  let hidden: { appId: number; viewer: string; rows: NativeHiddenRowPresentation } | undefined;

  function writeEntry(scope: NonNullable<typeof current>, entry: QueryEntry): void {
    let value = entry.value;
    if (isAchievementSchemaEntry(entry) && hidden?.appId === scope.appId && hidden.viewer === scope.viewer) {
      const { rows } = hidden;
      const schema = entry.value as AchievementSchema;
      // Steam groups hidden schema rows behind a single summary. Make only the
      // supported placeholders individually focusable while this page owns the list.
      value = { ...schema, groups: schema.groups.map(group => ({
        ...group, achievements: group.achievements.map(row => {
          const presentation = row.hidden ? rows.get(row.api_name) : undefined;
          return presentation === undefined || scope.sourceRows.get(row.api_name) !== presentation.row ? row
            : { ...row, hidden: false, name: presentation.details.title, description: presentation.details.description,
              ...(presentation.details.artwork ? { icon_unachieved: presentation.details.artwork } : {}) };
        }),
      })) };
    }
    entry.installed = scope.client.setQueryData(entry.queryKey, value);
  }

  function presentHiddenRows(appId: number, viewer: string, rows?: NativeHiddenRowPresentation): void {
    if (rows !== undefined) hidden = { appId, viewer, rows };
    else if (hidden?.appId === appId && hidden.viewer === viewer) hidden = undefined;
    else return;
    const scope = current;
    if (scope?.appId !== appId || scope.viewer !== viewer) return;
    for (const entry of scope.entries) {
      if (isAchievementSchemaEntry(entry) && entry.installed !== undefined
        && scope.client.getQueryData(entry.queryKey) === entry.installed) writeEntry(scope, entry);
    }
  }

  function clear() {
    const previous = current;
    current = undefined;
    if (previous === undefined) return;
    previous.unsubscribe?.();
    for (const entry of previous.entries) {
      if (entry.installed !== undefined && previous.client.getQueryData(entry.queryKey) === entry.installed) {
        // Keep mounted native observers attached while dropping our in-memory rows.
        void previous.client.resetQueries({ queryKey: entry.queryKey, exact: true }).catch(() => undefined);
      }
    }
  }

  async function publish(
    client: QueryClient,
    appId: number,
    viewer: string,
    model: NativeSteamAchievements,
    isCurrent: () => boolean,
    subsets?: readonly NativeSteamAchievementSet[],
    adapter?: NativeSteamAchievementQueryAdapter,
    retainMatchingQueries = false,
  ) {
    const currentSchemaV2 = client.getQueryData(["achievements", appId, "schema_v2"]) as { language?: unknown } | undefined;
    const language = typeof currentSchemaV2?.language === "string" && currentSchemaV2.language !== "" ? currentSchemaV2.language : undefined;
    const entries = buildAchievementQueries(appId, viewer, model, subsets, adapter, language);
    if (entries === undefined || !isCurrent()) return false;
    const previous = current;
    const updatingSameQueries = (subsets !== undefined || retainMatchingQueries) && previous?.client === client
      && previous.appId === appId && previous.viewer === viewer
      && entries.length === previous.entries.length && entries.every((entry, index) => {
        const existing = previous.entries[index];
        return existing?.installed !== undefined
          && existing.queryKey.length === entry.queryKey.length
          && existing.queryKey.every((part, position) => part === entry.queryKey[position])
          && client.getQueryData(entry.queryKey) === existing.installed;
      });
    if (updatingSameQueries) {
      // Keep the rendered rows available while adding sets or artwork.
      previous.unsubscribe?.();
      for (const [index, entry] of entries.entries()) entry.installed = previous.entries[index]?.installed;
    } else {
      clear();
    }
    const sourceRows = new Map([model, ...(subsets?.map(set => set.model) ?? [])].flatMap(set =>
      set.vecUnachieved.filter(row => row.bHidden).map(row => [row.strID, row] as const)));
    const next: NonNullable<typeof current> = { client, appId, viewer, entries, sourceRows };
    current = next;
    try {
      await Promise.all(entries.map(({ queryKey }) => client.cancelQueries({ queryKey, exact: true })));
      if (current !== next) return false;
      if (!isCurrent()) { clear(); return false; }
      for (const entry of entries) writeEntry(next, entry);
      next.unsubscribe = client.getQueryCache().subscribe((event) => {
        if (current !== next || event.type !== "updated" || event.action?.type !== "success" || event.action.manual) return;
        const key = event.query?.queryKey;
        const entry = entries.find(({ queryKey }) => key?.length === queryKey.length && queryKey.every((part, index) => part === key[index]));
        if (entry === undefined) return;
        if (!isCurrent()) { clear(); return; }
        writeEntry(next, entry);
      });
      return true;
    } catch {
      if (current === next) clear();
      return false;
    }
  }

  return { publish, clear, presentHiddenRows };
}
