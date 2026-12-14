export const trophyGrades = ["bronze", "silver", "gold", "platinum"] as const;
export type TrophyGrade = typeof trophyGrades[number];
export type TrophyCounts = Readonly<Record<TrophyGrade, number>>;

export function isTrophyGrade(value: unknown): value is TrophyGrade {
  return trophyGrades.some(grade => grade === value);
}
