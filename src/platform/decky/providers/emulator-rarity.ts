import { psnNeedsReconnect, subscribePsnAccount, readPsnAccount, fetchEmulatorRates as sony } from "./playstation/library";
import { xboxNetworkNeedsReconnect, subscribeXboxNetworkAccount, readXboxNetworkAccount, fetchEmulatorRates as xbox } from "./xbox-network/library";
import type { NativeSteamAchievements } from "../decky-native-steam-achievement-types";

export function parseEmulatorRates(data: unknown, ps: boolean) {
  const rates = new Map<number, number>();
  const seen = new Set<number>();
  if (Array.isArray(data)) for (const raw of data) {
    if (!raw || typeof raw !== "object") continue;
    const id = ps ? raw.trophyId : raw.id;
    const value = ps ? raw.trophyEarnedRate : raw.rarityPercent;
    if (!/^\d{1,10}$/u.test(String(id)) || !["string", "number"].includes(typeof id)) continue;
    const key = Number(id);
    if (seen.has(key)) { rates.delete(key); continue; }
    seen.add(key);
    if (typeof value !== "number" && !(typeof value === "string" && /^\d+(?:\.\d+)?$/u.test(value))) continue;
    const rate = Number(value);
    if (Number.isFinite(rate) && rate >= 0 && rate <= 100) rates.set(key, rate);
  }
  return rates;
}

type Entry = { until: number; rates?: Map<number, number>; pending?: Promise<void> };
const cache = new Map<string, Entry>();

export function canReadEmulatorRates(viewer: string, system: string): boolean {
  if (system === "xenia") return !!readXboxNetworkAccount(viewer) && !xboxNetworkNeedsReconnect(viewer);
  if (system === "rpcs3" || system === "shadps4") return !!readPsnAccount(viewer) && !psnNeedsReconnect(viewer);
  return true;
}

export function subscribeEmulatorAccounts(listener: () => void) {
  const ps = subscribePsnAccount(listener);
  const xbox = subscribeXboxNetworkAccount(listener);
  return () => { ps(); xbox(); };
}

export function resetEmulatorRates() {
  cache.clear();
}

// Only query exact trophy sets or Xbox 360 title IDs. Never delay a local unlock.
function lookup(viewer: string, set: string) {
  const ps = /^NPWR\d{5}_\d{2}$/u.test(set);
  if (!ps && !/^[A-F0-9]{8}$/u.test(set)) return;
  if (!canReadEmulatorRates(viewer, ps ? "rpcs3" : "xenia")) return;
  const account = (ps ? readPsnAccount(viewer) : readXboxNetworkAccount(viewer))?.id;
  if (!account) return;
  const key = JSON.stringify([viewer, account, set]);
  const prior = cache.get(key);
  if (prior && (prior.pending || Date.now() < prior.until)) return prior;
  if (cache.size >= 48) cache.delete(cache.keys().next().value!);
  const entry: Entry = { until: Date.now() + 300_000 };
  cache.set(key, entry);
  entry.pending = (ps ? sony(viewer, account, set) : xbox(viewer, account, String(parseInt(set, 16))))
    .then(data => {
      entry.rates = parseEmulatorRates(data, ps);
      if (entry.rates.size) entry.until = Date.now() + 3_600_000;
    }).catch(() => {}).finally(() => { delete entry.pending; });
  return entry;
}

export function warmToastRates(viewer: string, rows: readonly {id: number | string}[], titleId?: unknown) {
  const sets = typeof titleId === "string" ? [titleId] : new Set(rows.map(row => String(row.id).split(":")[0]!));
  for (const set of sets) lookup(viewer, set);
}

export function toastRate(viewer: string, id: number | string, titleId?: unknown) {
  const [set, number] = typeof id === "string" ? id.split(":") : [titleId, id];
  return typeof set === "string" ? lookup(viewer, set)?.rates?.get(Number(number)) : undefined;
}

export function enrichLocalRates(viewer: string, model: NativeSteamAchievements, refresh: () => void) {
  const grouped = new Map<string, typeof model.vecHighlight[number][]>();
  for (const row of [...model.vecHighlight, ...model.vecUnachieved]) {
    const [,set] = /^(?:rpcs3|shadps4|xenia):([^:]+):\d+$/u.exec(row.strID) ?? [];
    if (!set || (row.bHidden && !row.bAchieved) || row.flAchieved !== undefined) continue;
    if (!grouped.has(set)) grouped.set(set, []);
    grouped.get(set)!.push(row);
  }
  for (const [set, rows] of grouped) {
    const entry = lookup(viewer, set);
    if (!entry) continue;
    const apply = () => {
      let changed = false;
      for (const row of rows) {
        const rate = entry.rates?.get(Number(row.strID.split(":")[2]));
        if (rate === undefined || row.flAchieved !== undefined) continue;
        Object.assign(row, { flAchieved: rate });
        changed = true;
      }
      return changed;
    };
    if (entry.pending) void entry.pending.then(() => {
      if (entry.rates?.size && lookup(viewer, set) === entry && apply()) refresh();
    });
    else apply();
  }
}
