import type { ComponentProps } from "react";
import { DeckyNetworkProfile, type NetworkProfileSource } from "../network-profile";
import type { NetworkProfileReturn } from "../network-profile-model";
import type { LocalEmulatorTrophyCounts } from "../xenia/provider-state";
import {
  readHiddenPsnTitles, readSavedPsnProfileTitles, readPsnLinkedShortcuts, readPsnPlayHistory, refreshPsnPlayHistory, refreshPsnProfileTitles, setPsnTitleHidden,
  subscribePsnBinding, type PsnAccount, type PsnProfileTitle,
} from "./library";
import { PsnPlayStationSymbol } from "./shortcut-controls";

const systems = ["PS3", "PS4", "PS5", "PSVITA", "PSPC", "other"] as const;
type PsnSystem = typeof systems[number];
export type PsnProfileReturn = NetworkProfileReturn<PsnSystem>;

function getSystems(title: PsnProfileTitle): readonly PsnSystem[] {
  const tags = title.platforms.map(platform => platform.toUpperCase().replace(/[^A-Z0-9]/gu, ""));
  const supported = systems.filter(system => tags.includes(system) || (system === "PSPC" && tags.includes("PC")));
  return supported.length > 0 ? supported : ["other"];
}

const psnSource: NetworkProfileSource<PsnProfileTitle, PsnSystem> = {
  kind: "psn",
  label: "psnProfileProvider",
  loadGameError: "psnLoadFailed",
  scoreSort: "trophies",
  playHistory: { read: readPsnPlayHistory, refresh: refreshPsnPlayHistory },
  systems,
  systemLabels: { PS3: "emulatorToastPs3", PS4: "emulatorToastPs4", PS5: "psnProfilePs5",
    PSVITA: "psnProfileVita", PSPC: "psnProfilePc", other: "xboxNetworkSystemOther" },
  getSystems,
  readTitles: readSavedPsnProfileTitles,
  async refreshTitles(viewer, force) {
    const result = await refreshPsnProfileTitles(viewer, force);
    if (typeof result !== "string") return result;
    return result === "reconnect" ? "psnSessionExpired" : "psnLoadFailed";
  },
  readHidden: readHiddenPsnTitles,
  hideTitle: (viewer, title) => setPsnTitleHidden(viewer, title, true),
  readShortcuts: readPsnLinkedShortcuts,
  subscribe: subscribePsnBinding,
  getTotals(titles) {
    if (titles.length === 0) return {};
    let earned = 0;
    let total = 0;
    let earnedKnown = true;
    let totalKnown = true;
    const trophyCounts: { -readonly [Grade in keyof LocalEmulatorTrophyCounts]: number } = { bronze: 0, silver: 0, gold: 0, platinum: 0 };
    for (const title of titles) {
      if (title.earnedTrophies === undefined || title.earnedAchievements === undefined) earnedKnown = false;
      else {
        earned += title.earnedAchievements;
        trophyCounts.bronze += title.earnedTrophies.bronze;
        trophyCounts.silver += title.earnedTrophies.silver;
        trophyCounts.gold += title.earnedTrophies.gold;
        trophyCounts.platinum += title.earnedTrophies.platinum;
      }
      if (title.totalAchievements === undefined) totalKnown = false;
      else total += title.totalAchievements;
    }
    return { earned: earnedKnown ? earned : undefined, total: totalKnown ? total : undefined, trophyCounts: earnedKnown ? trophyCounts : undefined };
  },
};

export function DeckyPsnProfile({ account, ...props }: Omit<
  ComponentProps<typeof DeckyNetworkProfile<PsnProfileTitle, PsnSystem>>, "name" | "profileIcon" | "source" | "accountId"
> & { readonly account: PsnAccount }): JSX.Element {
  return <DeckyNetworkProfile {...props} accountId={account.id} name={account.onlineId}
    profileIcon={<PsnPlayStationSymbol size={36} />} source={psnSource} />;
}
