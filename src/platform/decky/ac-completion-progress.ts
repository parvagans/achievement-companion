export function almostLeft(earned: number, total: number | undefined): number {
  if (!total || total <= 0 || !Number.isSafeInteger(total) || !Number.isSafeInteger(earned)) return 0;
  const left = total - earned;
  return left >= 1 && left <= 5 && earned / total >= 0.8 ? left : 0;
}

export function nextMilestone(tracked: number) {
  const goal = tracked < 100 ? 100 : tracked < 500 ? 500 : (Math.floor(tracked / 1000) + 1) * 1000;
  const from = goal === 100 ? 0 : goal === 500 ? 100 : goal === 1000 ? 500 : goal - 1000;
  return { goal, remaining: goal - tracked, share: (tracked - from) / (goal - from) };
}
