type HomeProvider = "steam" | "retroachievements";

const rails = new Map<HomeProvider, { focusedKey?: string; scrollLeft: number }>();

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
}
