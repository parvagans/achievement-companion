import type { MilestoneUnlock } from "./ac-milestone-model";

export function rarityTier(rate?: number) {
  if (!Number.isFinite(rate) || !rate || rate <= 0 || rate > 100) return "unknown";
  return rate < 0.1 ? "legendary" : rate < 1 ? "ultra" : rate < 5 ? "veryRare"
    : rate < 10 ? "rare" : rate < 25 ? "scarce" : rate < 50 ? "uncommon" : "common";
}

export const historyKinds = [
  "players", "provider_accounts", "games", "game_releases", "achievement_sets", "achievements",
  "unlock_events", "unlocks", "game_progress", "completions", "sessions", "rarity_history",
  "milestone_definitions", "milestones", "challenges", "player_challenges", "schema_migrations", "verification", "milestone_recaps",
] as const;
export type HistoryKind = typeof historyKinds[number];
export type HistoryIdentity = ReturnType<typeof historyIdentity>;
export function historyIdentity(event: MilestoneUnlock) {
  const { provider, history: h, id } = event;
  const owner = h?.account || "local";
  const game = h?.release || "shortcut-" + event.appId;
  const group = h?.set || "base";
  const mode = h?.mode || "default";
  const account = JSON.stringify([provider, owner]);
  const release = JSON.stringify([provider, game]);
  const set = JSON.stringify([provider, game, group]);
  const achievement = JSON.stringify([provider, game, group, id]);
  const progress = JSON.stringify([provider, owner, mode, game, group]);
  const key = JSON.stringify([provider, owner, mode, game, group, id]);
  return { account, release, set, achievement, mode, progress, key };
}

export function acceptsUnlock(event: MilestoneUnlock, since: number, now: number) {
  return Number.isSafeInteger(event.appId) && event.appId > 0 && event.appId <= 0xffffffff &&
    typeof event.provider === "string" && !!event.provider.trim() && event.provider.length <= 160 &&
    typeof event.id === "string" && !!event.id.trim() && event.id.length <= 512 && Number.isSafeInteger(event.at) &&
    event.at >= Math.floor(since / 1000) * 1000 && event.at <= now + 1500;
}
