import { nativeSteamText as t, formatNativeSteamPercent, readNativeSteamLocale } from "./native-localization";
import type { Milestone } from "./decky-milestones";

export const milestoneLabels = {
  first: "mileFirst", rare: "mileRare", ultra: "mileUltra", streak: "mileStreak", personal: "milePersonal",
} as const;
interface MilestoneSymbol {
  color: string;
  path: string;
  rule?: "evenodd";
  facets?: string;
  cut?: string;
}

export type MarkKind = Milestone["kind"] | "completed";
export const milestoneSymbols: Record<MarkKind, MilestoneSymbol> = {
  first: { color: "#77dfff", path: "M4 2H7V22H4ZM8.5 3H21L17 8.5L21 14H8.5Z" },
  rare: { color: "#ffcf70", path: "M1 9L6 3H18L23 9L12 22Z", facets: "M1 9H23M6 3L8.5 9L12 22L15.5 9L18 3M8.5 9L12 3L15.5 9" },
  ultra: { color: "#67ffde", path: "M10 3C11 9 13 12 19 13C13 14 11 17 10 23C9 17 7 14 1 13C7 12 9 9 10 3ZM18.5 1C19 4 20 5 23 5.5C20 6 19 7 18.5 10C18 7 17 6 14 5.5C17 5 18 4 18.5 1Z" },
  streak: { color: "#ceacff", path: "M12 1C13 6 20.5 9 20.5 15C20.5 19.7 16.7 23 12 23C7.3 23 3.5 19.7 3.5 15C3.5 12 5 9.5 7 8C7 10 8 11.5 9.5 12C8.5 8 9.5 4 12 1Z", cut: "M12 12.5C13 15 15.8 16.2 15.8 18.8C15.8 20.8 14.1 22 12 22C9.9 22 8.2 20.8 8.2 18.8C8.2 16.2 11 15 12 12.5Z" },
  personal: { color: "#ffab91", rule: "evenodd", path: "M6 2H18V4H22V7C22 10.3 20 12.4 17.4 12.8C16.5 14.6 15 15.8 13.2 16.1V19H17V22H7V19H10.8V16.1C9 15.8 7.5 14.6 6.6 12.8C4 12.4 2 10.3 2 7V4H6ZM6 6H4V7C4 8.8 4.8 10.1 6 10.7ZM18 6V10.7C19.2 10.1 20 8.8 20 7V6Z" },
  completed: { color: "#e6ecfa", path: "M3 8L8 12L12 4L16 12L21 8L19 18H5ZM5 19.5H19V22H5ZM1 7a2 2 0 1 1 4 0a2 2 0 1 1-4 0ZM10 3.5a2 2 0 1 1 4 0a2 2 0 1 1-4 0ZM19 7a2 2 0 1 1 4 0a2 2 0 1 1-4 0Z" },
};

export const markKind = (award: Milestone): MarkKind => award.completed ? "completed" : award.kind;

export function milestoneTitle(award: Milestone, rate?: number, trophy = false) {
  if (award.kind === "first" && trophy) return t("mileFirstTrophy");
  if (award.kind === "streak") return award.completed ? t("emulatorToastCompleted", { percent: formatNativeSteamPercent(1) })
    : award.count === 1 ? t("mileGoalMet") : t("mileWeeks", { count: award.count });
  if (award.kind === "personal") return t("mileTotal", { count: award.count.toLocaleString(readNativeSteamLocale()) });
  const label = t(milestoneLabels[award.kind]);
  return rate && (award.kind === "rare" || award.kind === "ultra")
    ? label + " · " + formatNativeSteamPercent(rate / 100) : label;
}
