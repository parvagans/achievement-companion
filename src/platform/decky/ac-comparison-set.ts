import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import type { ComparisonAchievement } from "./decky-comparison-model";
import type { NativeSteamAchievements } from "./decky-native-steam-achievement-types";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import { raRows } from "./decky-comparison-model";
import { isRetroAchievementsUnlockedInMode } from "./decky-retroachievements-unlock-mode";

export interface ComparisonProjection {
  readonly titleId?: string;
  readonly setId?: string;
  readonly accountId?: string;
  readonly model: NativeSteamAchievements;
  readonly queryBase?: NativeSteamAchievements;
  readonly querySubsets?: readonly { readonly id: number; readonly model: NativeSteamAchievements }[];
}

export type LocalComparisonSet = {
  provider?: string | undefined;
  key: string;
  total: number;
  count: number;
  bits: string;
  rows: ComparisonAchievement[];
  raMode?: NativeRetroAchievementsProjection["mode"];
  alternatives?: readonly LocalComparisonSet[];
};

// Both contains the underlying unlock modes. Only derive a narrower set when
// every earned badge has mode evidence. Never promote a softcore unlock.
export function retroComparisonSet(sets: readonly NativeRetroAchievementsProjection[],
  mode: NativeRetroAchievementsProjection["mode"]): LocalComparisonSet {
  if (!sets.length || sets.some(s => !s.raGameId || s.mode !== mode || s.achievements.length !== s.total))
    throw Error("Incomplete RA set");
  const game = JSON.stringify(sets.map(s => s.raGameId).sort());
  const make = (target: typeof mode): LocalComparisonSet => {
    const rows = sets.flatMap(set => raRows(target === mode || target === "both" ? set : {
      ...set, mode: target, achievements: set.achievements.map(a => ({
        ...a, isUnlocked: isRetroAchievementsUnlockedInMode(a, target),
      })),
    }));
    return { ...comparisonSet("retroachievements", game, target, rows), raMode: target };
  };
  const primary = make(mode);
  if (mode === "both" && sets.every(set => set.achievements.every(a => !a.isUnlocked ||
    isRetroAchievementsUnlockedInMode(a, "hardcore") || isRetroAchievementsUnlockedInMode(a, "softcore")))) {
    primary.alternatives = [make("hardcore"), make("softcore")];
  }
  return primary;
}

// The private history hashes are viewer-specific. Build a separate, deterministic
// identity from provider IDs only. Sorting by code unit works across UI languages.
export function comparisonSet(provider: string, title: string, mode: string, rows: ComparisonAchievement[],
  canonical: (id: string) => string = id => id): LocalComparisonSet {
  if (!provider || !title || !mode || !rows.length || rows.length > 8192) throw Error("Incomplete set");
  const byId = new Map<string, ComparisonAchievement>();
  for (const row of rows) {
    if (typeof row.strID !== "string" || !row.strID.trim() || typeof row.bAchieved !== "boolean") {
      throw Error("Unknown achievement");
    }
    const id = canonical(row.strID);
    if (!id || byId.has(id)) throw Error("Duplicate achievement");
    byId.set(id, row);
  }
  const ids = [...byId.keys()].sort();
  const ordered = ids.map(id => byId.get(id)!);
  const bytes = new TextEncoder().encode(JSON.stringify(["ac-comparison-v1", provider, title, mode, ids]));
  return {
    provider, key: bytesToHex(sha256(bytes)), total: ordered.length, count: ordered.filter(row => row.bAchieved).length,
    bits: ordered.map(row => row.bAchieved ? "1" : "0").join(""), rows: ordered,
  };
}

export function projectionRows(projection: ComparisonProjection, selected?: number) {
  const model = selected === undefined ? projection.model : selected === 0 ? projection.queryBase ?? projection.model
    : projection.querySubsets?.find(set => set.id === selected)?.model;
  if (!model?.nTotal) throw Error("Missing set");
  const rows = [...model.vecHighlight, ...model.vecAchievedHidden, ...model.vecUnachieved];
  if (rows.length !== model.nTotal || rows.filter(row => row.bAchieved).length !== model.nAchieved) {
    throw Error("Incomplete progress");
  }
  return rows.map(row => ({ ...row, points: row.xeniaScore?.gamerscore ?? row.xboxNetworkScore?.gamerscore }));
}

export function consoleComparisonSet(provider: string, projection: ComparisonProjection, selected?: number,
  base?: Record<string, unknown>) {
  const rows = projectionRows(projection, selected);
  if (provider === "rpcs3") {
    const sets = rows.map(row => /^rpcs3:(NPWR\d{5}_\d{2}):\d+$/u.exec(row.strID)?.[1]);
    if (sets.some(id => !id)) throw Error("Missing trophy set");
    return comparisonSet(provider, [...new Set(sets)].sort().join(","), "standard", rows);
  }
  if (provider === "psn") {
    if (!base?.["service"] || !base["npwr"]) throw Error("Missing PSN identity");
    if (projection.titleId !== undefined && projection.titleId !== base["npwr"]) throw Error("Changed PSN identity");
    // A bundled trophy list can appear as the main or an extra title on another Deck.
    // Normalize the primary prefix for matching but keep native IDs for pinning.
    return comparisonSet(provider, "trophies", "standard", rows,
      id => id.replace(/^psn:(\d+)$/u, `psn:${base["service"]}:${base["npwr"]}:$1`));
  }
  return comparisonSet(provider, projection.titleId ?? projection.setId ?? "", "standard", rows);
}

// Validate known schema membership before presenting a partial Steam response as a game total.
export function verifySteamSet(schema: unknown, selected: number | undefined, rows: ComparisonAchievement[]) {
  type Group = { id: number; archived?: boolean; developeronly?: boolean;
    achievements?: { api_name: string; archived?: boolean }[] };
  const groups = (schema as { groups?: Group[] } | undefined)?.groups;
  if (!groups?.length) return;
  const live = groups.filter(group => !group.archived && !group.developeronly
    && (selected === undefined || group.id === selected));
  const names = new Set(live.flatMap(group => (group.achievements ?? [])
    .filter(row => !row.archived).map(row => row.api_name)));
  if (names.size && (names.size !== rows.length || rows.some(row => !names.has(row.strID)))) {
    throw Error("Incomplete Steam set");
  }
}

// Never invent unlock dates for a comparison. The actor's current rows supply
// artwork, translated labels and spoiler visibility on both sides.
export function comparisonRows(set: LocalComparisonSet, bits: string): ComparisonAchievement[] {
  if (bits.length !== set.total || /[^01]/u.test(bits)) throw Error("Invalid achievement states");
  const scored = set.rows.every(row => Number.isFinite(row.points));
  return set.rows.map((row, i) => ({
    ...row, bAchieved: bits[i] === "1", rtUnlocked: 0, points: scored ? row.points : undefined,
  }));
}
