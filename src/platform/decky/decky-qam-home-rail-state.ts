type HomeProvider = "steam" | "retroachievements";

const rails = new Map<HomeProvider, { focusedKey?: string; scrollLeft: number }>();
const statsOrigins = new Map<HomeProvider, "stats" | "profile">();

export function saveDeckyQamStatsOrigin(provider: HomeProvider, origin: "stats" | "profile"): void {
  statsOrigins.set(provider, origin);
}

export function readDeckyQamStatsOrigin(provider: HomeProvider): "stats" | "profile" {
  return statsOrigins.get(provider) ?? "stats";
}

export function getDeckyQamHomeRailState(provider: HomeProvider) {
  let state = rails.get(provider);
  if (state === undefined) {
    state = { scrollLeft: 0 };
    rails.set(provider, state);
  }
  return state;
}

export function resetDeckyQamHomeRailState(): void {
  rails.clear();
  statsOrigins.clear();
}
