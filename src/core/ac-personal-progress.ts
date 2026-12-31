export type LedgerRow = {
  gameKey?: string; id?: string; at: number; appId?: number; historicalCard?: true; provider: string; rate?: number; game?: string; title?: string; completed?: boolean;
};

export const targets = {
  unlocks: [0, 5, 10, 15, 20, 25, 30, 50, 75, 100, 150, 200, 300, 500],
  rare: [0, 1, 2, 3, 5, 10, 15, 20, 30, 50],
  games: [0, 2, 3, 4, 5, 8, 10, 15, 20, 25],
} as const;
export type Metric = keyof typeof targets;
export const metrics: Metric[] = ["unlocks", "rare", "games"];
export type Goals = Record<Metric, number>;
export function parseGoals(raw?: string): Goals {
  const clean = { unlocks: 0, rare: 0, games: 0 };
  if (!raw) return clean;
  try {
    const data = JSON.parse(raw);
    for (const id of metrics) if (targets[id].some(n => n === data?.[id])) clean[id] = data[id];
  } catch { /* Leave personal goals off for unreadable settings. */ }
  return clean;
}

export function monthStart(at: number) {
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}

function period(at: number) {
  return { at, unlocks: 0, rare: 0, games: 0, days: 0, rarest: undefined as LedgerRow | undefined,
    titles: new Set<string>(), daily: new Map<number, number>() };
}
export type Period = ReturnType<typeof period>;

export function personalProgress(now: number) {
  const current = period(monthStart(now));
  const months = new Map([[current.at, current]]);
  const games = new Map<string, LedgerRow>(), providers = new Map<string, LedgerRow>(), finishes = new Map<string, LedgerRow>();
  const rare: LedgerRow[] = [], ultra: LedgerRow[] = [];
  function remember(map: Map<string, LedgerRow>, key: string, row: LedgerRow) {
    if ((map.get(key)?.at ?? 0) < row.at) map.set(key, row);
  }
  function newest(rows: Iterable<LedgerRow>) {
    return Array.from(rows).sort((a, b) => b.at - a.at);
  }
  // IndexedDB keys are unique, but a second page or a replayed event must
  // never turn one achievement into multiple unlocks in a report.
  const counted = new Set<string>();
  function add(row: LedgerRow) {
    if (!Number.isSafeInteger(row.at) || row.at <= 0 || row.at > now + 1500) return;
    const hasGame = row.appId === undefined ? row.historicalCard && !!row.gameKey && !!row.game :
      Number.isSafeInteger(row.appId) && row.appId > 0 && row.appId <= 0xffffffff;
    if (!hasGame || typeof row.provider !== "string" || !row.provider.trim()) return;
    if (row.id !== undefined) {
      if (typeof row.id !== "string" || !row.id.trim()) return;
      const identity = JSON.stringify([row.provider, row.appId, row.id]);
      if (counted.has(identity)) return;
      counted.add(identity);
    }
    const start = monthStart(row.at);
    const month = months.get(start) ?? period(start);
    months.set(start, month);
    const day = new Date(row.at).setHours(0, 0, 0, 0);
    month.daily.set(day, (month.daily.get(day) ?? 0) + 1);
    month.days = month.daily.size;
    month.unlocks++;
    const key = row.gameKey ?? row.provider + ":" + row.appId;
    remember(games, key, row);
    remember(providers, row.provider, row);
    if (row.completed === true) remember(finishes, key, row);
    month.titles.add(key);
    month.games = month.titles.size;
    if (typeof row.rate === "number" && row.rate > 0 && row.rate <= 100) {
      if (row.rate < 10) { month.rare++; rare.push(row); }
      if (row.rate < 1) ultra.push(row);
      if (!month.rarest || row.rate < month.rarest.rate! ||
        (row.rate === month.rarest.rate && row.at < month.rarest.at)) month.rarest = row;
    }
  }
  function finish() {
    const history = [...months.values()].sort((a,b) => b.at - a.at);
    let day = { at: 0, count: 0 }, best: Period | undefined, rarest: LedgerRow | undefined;
    for (const month of history) {
      if (month.unlocks && (!best || month.unlocks > best.unlocks)) best = month;
      for (const [at, count] of month.daily) {
        if (count > day.count || (count === day.count && at > day.at)) day = { at, count };
      }
      if (month.rarest && (!rarest || month.rarest.rate! < rarest.rate!)) rarest = month.rarest;
    }
    return { current, history, day, best, rarest, collections: [
      { id: "mileExplorer", value: games.size, entries: newest(games.values()), levels: [3, 10, 25, 50, 100], kind: "first" },
      { id: "mileCollector", value: rare.length, entries: newest(rare), levels: [1, 5, 25, 50, 100], kind: "rare" },
      { id: "mileDiscover", value: ultra.length, entries: newest(ultra), levels: [1, 3, 10, 25, 50], kind: "ultra" },
      { id: "mileAcross", value: providers.size, entries: newest(providers.values()), levels: [2, 3, 5, 8], kind: "personal" },
      { id: "mileFinishers", value: finishes.size, entries: newest(finishes.values()), levels: [1, 3, 5, 10, 25], kind: "completed" },
    ] as const };
  }
  return { add, finish };
}
