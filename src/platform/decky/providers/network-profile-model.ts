import type { LocalEmulatorTrophyCounts } from "./xenia/provider-state";

export interface NetworkProfileTitle {
  readonly id: string;
  readonly title: string;
  readonly artworkUrl?: string;
  readonly lastPlayedAt?: number;
  readonly earnedAchievements?: number;
  readonly totalAchievements?: number;
  readonly earnedGamerscore?: number;
  readonly totalGamerscore?: number;
  readonly trophyCounts?: LocalEmulatorTrophyCounts;
}

export const networkProfileGameFilters = ["all", "remaining", "unfinished", "perfected", "no-achievements"] as const;
export type NetworkProfileGameFilter = typeof networkProfileGameFilters[number];
export const defaultNetworkProfileGameSort = "recently-played";
export type NetworkProfileGameSort = typeof defaultNetworkProfileGameSort | "gamerscore" | "trophies" | "title" | "title-desc" | "completion" | "fewest-remaining";

export interface NetworkProfileReturn<System extends string> {
  readonly titleId: string;
  readonly scrollTop: number;
  readonly system: System | "all";
  readonly gameFilter: NetworkProfileGameFilter;
  readonly gameSort: NetworkProfileGameSort;
}

function completion(title: NetworkProfileTitle): { readonly remaining: number; readonly total: number } | undefined {
  const { earnedAchievements, totalAchievements } = title;
  return earnedAchievements === undefined || totalAchievements === undefined || earnedAchievements > totalAchievements
    ? undefined : { remaining: totalAchievements - earnedAchievements, total: totalAchievements };
}

export function matchesNetworkProfileGameFilter(title: NetworkProfileTitle, filter: NetworkProfileGameFilter): boolean {
  if (filter === "all") return true;
  const counts = completion(title);
  if (counts === undefined) return false;
  const { total, remaining } = counts;
  if (filter === "remaining") return remaining > 0;
  if (filter === "unfinished") return remaining > 0 && remaining < total;
  if (filter === "perfected") return total > 0 && remaining === 0;
  return total === 0;
}

export function compareNetworkProfileGames(a: NetworkProfileTitle, b: NetworkProfileTitle, sort: NetworkProfileGameSort): number {
  const byTitle = a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
  if (sort === "recently-played") return (b.lastPlayedAt ?? 0) - (a.lastPlayedAt ?? 0) || byTitle;
  if (sort === "title" || sort === "title-desc") return sort === "title" ? byTitle : -byTitle;
  if (sort === "gamerscore") return (b.earnedGamerscore ?? -1) - (a.earnedGamerscore ?? -1) || byTitle;
  if (sort === "trophies") return (b.earnedAchievements ?? -1) - (a.earnedAchievements ?? -1) || byTitle;
  const rank = (title: NetworkProfileTitle): number => {
    const counts = completion(title);
    if (counts === undefined || counts.total === 0) return Infinity;
    return sort === "completion" ? counts.remaining / counts.total : counts.remaining;
  };
  return rank(a) - rank(b) || byTitle;
}
