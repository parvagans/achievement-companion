import { APP_VERSION } from "../../generated/version";
import { acceptsUnlock, historyIdentity, rarityTier } from "@core/ac-history-model";
import type { Milestone, MilestoneUnlock } from "@core/ac-milestone-model";
import { writeHistory } from "./ac-history-db";
import { historySettings } from "./ac-history-settings";

const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
type Session = { viewer: string; key: string; start: number; resumed: number; activeMs: number;
  release?: string; lastEarned?: number; total?: number };
const active = new Map<number, Session>();
const initialized = new Set<string>();
const queues = new Map<string, Promise<void>>();
export function queueHistory<T>(viewer: string, write: () => Promise<T>) {
  const operation = (queues.get(viewer) ?? Promise.resolve()).then(write);
  const tail = operation.then(() => undefined).catch(() => { console.warn("[AC] Local history write failed"); });
  queues.set(viewer, tail);
  void tail.then(() => { if (queues.get(viewer) === tail) queues.delete(viewer); });
  return operation;
}

export function startHistory(viewer: string) {
  const prefs = historySettings(viewer);
  if (!prefs.enabled) return;
  initialized.add(viewer);
  return queueHistory(viewer, () => writeHistory(viewer, (tx, put) => {
    const player = tx.objectStore("ac_history").get([viewer, "players", "self"]);
    player.onsuccess = () => {
      if (!player.result) put("schema_migrations", "3", { version: 3, at: Date.now(), legacy: "unlocks" });
      put("players", "self", { ...(player.result?.data ?? {
        uuid: crypto.randomUUID(), firstVersion: APP_VERSION, start: prefs.start,
      }), timezone: zone(), lastVersion: APP_VERSION });
    };
  })).catch(() => { initialized.delete(viewer); });
}

export function sessionChange(viewer: string | undefined, appId: number, running: boolean, reason = "exit") {
  const previous = active.get(appId);
  if (previous && (!running || previous.viewer !== viewer)) {
    const elapsed = Date.now() - previous.resumed;
    if (previous.resumed && elapsed > 0 && elapsed <= 90_000) previous.activeMs += elapsed;
    active.delete(appId);
    checkpoint(appId, previous, reason);
  }
  if (!viewer || !running || active.has(appId)) return;
  const prefs = historySettings(viewer);
  if (!prefs.enabled || !prefs.sessions) return;
  const start = Date.now();
  const entry = { viewer, start, key: crypto.randomUUID(), resumed: start, activeMs: 0 };
  active.set(appId, entry);
  checkpoint(appId, entry);
}

function checkpoint(appId: number, entry: NonNullable<ReturnType<typeof active.get>>, endReason?: string) {
  const data = { ...entry, appId, endReason: endReason ?? "interrupted", observedUntil: Date.now(), confidence: "observed" };
  void queueHistory(entry.viewer, () => writeHistory(entry.viewer, (_, put) => put("sessions", entry.key, data))).catch(() => undefined);
}

export function tickSessions(action: "pause" | "resume" | "tick" | "stop", viewer?: string) {
  const now = Date.now();
  for (const [id, entry] of active) {
    if (viewer && entry.viewer !== viewer) continue;
    const elapsed = now - entry.resumed;
    if (entry.resumed && elapsed > 0 && elapsed <= 90_000) entry.activeMs += elapsed;
    entry.resumed = action === "pause" || (!entry.resumed && action !== "resume") ? 0 : now;
    if (action === "stop") sessionChange(undefined, id, false, "interrupted");
    else checkpoint(id, entry);
  }
}

export function saveTrackedUnlock(viewer: string, event: MilestoneUnlock, awards: Milestone[] = [],
  type: "earned" | "reset" | "revoked" | "corrected" = "earned") {
  const prefs = historySettings(viewer);
  const observed = Date.now();
  if (!prefs.enabled || !acceptsUnlock(event, prefs.since, observed)) return Promise.resolve();
  if (!initialized.has(viewer)) void startHistory(viewer);
  const { appId, provider, at, id, rate, history: h } = event;
  const { key, account, mode, release, set, achievement, progress } = historyIdentity(event);
  const session = active.get(appId);
  const sessionId = session?.viewer === viewer && at >= session.start - 999 ? session.key : undefined;
  if (sessionId && session) {
    session.release = release;
    if (h?.earned !== undefined) session.lastEarned = h.earned;
    if (h?.total !== undefined) session.total = h.total;
  }
  const source = h?.source ?? provider;
  const validRate = rarityTier(rate) !== "unknown";
  const game = event.game?.slice(0, 160);
  const title = event.title?.slice(0, 160);
  return queueHistory(viewer, () => writeHistory(viewer, (tx, put) => {
    const store = tx.objectStore("ac_history");
    const rows = tx.objectStore("unlocks");
    const ownership = store.get([viewer, "unlocks", key]);
    ownership.onsuccess = () => {
      const owned = ownership.result?.data;
      if (owned && at < owned.at && type !== "corrected") return;
      const snapshot = { rate, source: h?.rateSource ?? source, observed, mode: h?.rateMode ?? mode };
      if (type === "earned" && owned?.earned) {
        if (validRate && rate !== owned.latestRate) {
          put("rarity_history", crypto.randomUUID(), { ...snapshot, eventId: owned.eventId, achievement });
          put("unlocks", key, { ...owned, latestRate: rate });
          if (owned.latestRate === undefined) {
            const row = rows.get([viewer, provider, owned.appId, owned.eventId]);
            row.onsuccess = () => { if (row.result) rows.put({ ...row.result, rate, rateObserved: observed }); };
          }
        }
        return;
      }
      if (type !== "earned" && !owned?.earned) return;
      if (type === "earned" && owned && at <= owned.at) return;
      const eventId = crypto.randomUUID();
      const earned = type === "earned" || type === "corrected";
      const revision = JSON.stringify([set, h?.total ?? null, h?.revision ?? null]);
      const fact = { eventId, type, provider, account, release, set, revision, achievement, mode, appId,
        at, observed, timezone: zone(), sessionId, source, accuracy: h?.estimated ? "estimated" : "provider",
        rate: validRate && earned ? snapshot : undefined, points: h?.points, score: h?.score, grade: h?.grade,
        total: h?.total, position: h?.earned, version: APP_VERSION, previous: owned?.eventId };
      put("unlock_events", eventId, fact);
      put("unlocks", key, { eventId, at, earned, appId, latestRate: validRate && earned ? rate : undefined });
      if (type === "corrected" || type === "revoked") rows.delete([viewer, provider, owned.appId, owned.eventId]);
      if (earned) {
        rows.add({ viewer, provider, appId, id: eventId, gameKey: release, at, game, title,
          rate: validRate ? rate : undefined, rateObserved: validRate ? observed : undefined, completed: !!event.completed });
        if (validRate) put("rarity_history", eventId, { ...snapshot, eventId, achievement });
      }
      put("provider_accounts", account, { provider, account: h?.account });
      put("games", release, { game, provider });
      put("game_releases", release, { game, provider, externalId: h?.release, platform: h?.platform, appId,
        developer: h?.developer, publisher: h?.publisher, genre: h?.genre });
      put("achievement_sets", revision, { set, release, total: h?.total, externalId: h?.set });
      put("achievements", achievement, { set, id, title, hidden: h?.hidden, description: h?.description?.slice(0, 512),
        requirement: h?.requirement, points: h?.points, score: h?.score, grade: h?.grade });
      const current = store.get([viewer, "game_progress", progress]);
      current.onsuccess = () => {
        const last = current.result?.data;
        const first = earned ? Math.min(last?.first ?? at, at) : last?.first;
        if (!last || at >= last.at || type === "corrected") put("game_progress", progress, {
          at, revision, first, earned: h?.earned, total: h?.total, eventId, completed: earned && !!event.completed });
        if (earned && event.completed) put("completions", eventId, {
          eventId, at, revision, progress, total: h?.total, earned: h?.earned, firstObservedUnlock: first });
      };
      for (const award of awards) {
        const definition = award.kind + ":1";
        put("milestone_definitions", definition, { kind: award.kind, version: 1 });
        put("milestones", eventId + ":" + definition, { eventId, definition, at, value: award.count });
        if (award.kind === "streak") {
          put("challenges", "weekly:1", { unlocks: 5, rareBelow: 10, completions: 1, match: "any" });
          put("player_challenges", eventId, { eventId, at, definition: "weekly:1", streak: award.count });
        }
      }
    };
  }));
}

export function clearHistoryPlayer(viewer: string) { initialized.delete(viewer); }
export async function flushHistory(viewer: string) { await queues.get(viewer); }
