import { nativeSteamText as t, formatNativeSteamPercent, readNativeSteamLocale } from "./native-localization";
import type { Milestone } from "./decky-milestones";

export const milestoneLabels = {
  first: "mileFirst", rare: "mileRare", ultra: "mileUltra", streak: "mileStreak", personal: "milePersonal",
} as const;
export const milestoneColors = {
  first: "#77dfff", rare: "#ffcf70", ultra: "#67ffde", streak: "#ceacff", personal: "#ffab91",
};

export function milestoneTitle(award: Milestone, rate?: number, trophy = false) {
  if (award.kind === "first" && trophy) return t("mileFirstTrophy");
  if (award.kind === "streak") return award.completed ? t("emulatorToastCompleted", { percent: formatNativeSteamPercent(1) })
    : award.count === 1 ? t("mileGoalMet") : t("mileWeeks", { count: award.count });
  if (award.kind === "personal") return t("mileTotal", { count: award.count.toLocaleString(readNativeSteamLocale()) });
  const label = t(milestoneLabels[award.kind]);
  return rate && (award.kind === "rare" || award.kind === "ultra")
    ? label + " · " + formatNativeSteamPercent(rate / 100) : label;
}

export const milestonePaths = {
  streak: "M13 1C19 7 15 9 18 12L20 9C26 22 10 28 4 18C2 14 4 10 6 8L7 12Q12 9 13 1Z",
  first: "M16 3A5 5 0 0 0 11 10L2 19V22H6V19H9V16L14 12A5 5 0 1 0 16 3ZM16 6A2 2 0 1 1 16 10A2 2 0 1 1 16 6",
  rare: "M2 9L7 3H17L22 9L12 22ZM3 9H21M7 3L12 22L17 3",
  ultra: "M12 1L16 8L23 12L16 16L12 23L8 16L1 12L8 8ZM12 7L9 12L12 17L15 12Z",
  personal: "M12 2L15 8L22 9L17 14L18 21L12 18L6 21L7 14L2 9L9 8Z",
};
