import type { ComponentProps } from "react";
import { getXboxNetworkProfileGamerscore, getXboxNetworkTitleSystems, xboxNetworkSystems,
  type XboxNetworkTitleSystem,
} from "../../../../providers/xbox-network/profile";
import { DeckyNetworkProfile, type NetworkProfileReturn, type NetworkProfileSource } from "../network-profile";
import {
  readHiddenXboxNetworkTitles, readSavedXboxNetworkProgress, readSavedXboxNetworkTitles, readXboxNetworkLinkedShortcuts,
  refreshXboxNetworkTitles, setXboxNetworkTitleHidden, subscribeXboxNetworkBinding,
  type XboxNetworkAccount, type XboxNetworkTitle,
} from "./library";
import { XboxNetworkSymbol } from "./symbol";

export type XboxNetworkProfileReturn = NetworkProfileReturn<XboxNetworkTitleSystem>;

const xboxSource: Omit<NetworkProfileSource<XboxNetworkTitle, XboxNetworkTitleSystem>, "getTotals"> = {
  kind: "xbox-network",
  label: "xboxNetworkProvider",
  loadGameError: "xboxNetworkLoadFailed",
  scoreSort: "gamerscore",
  systems: xboxNetworkSystems,
  systemLabels: {
    "xbox-360": "xboxNetworkSystem360", "xbox-one": "xboxNetworkSystemOne",
    "xbox-series": "xboxNetworkSystemSeries", pc: "xboxNetworkSystemPc", other: "xboxNetworkSystemOther",
  },
  getSystems: getXboxNetworkTitleSystems,
  readTitles: readSavedXboxNetworkTitles,
  async refreshTitles(viewer, force) {
    const result = await refreshXboxNetworkTitles(viewer, force);
    if (typeof result !== "string") return result;
    return result === "reconnect" ? "xboxNetworkSessionExpired"
      : result === "rate-limited" ? "xboxNetworkRateLimited" : "qamGamesUnavailable";
  },
  readHidden: readHiddenXboxNetworkTitles,
  hideTitle: (viewer, title) => setXboxNetworkTitleHidden(viewer, title, true),
  readShortcuts: readXboxNetworkLinkedShortcuts,
  subscribe: subscribeXboxNetworkBinding,
  withSavedProgress(title, viewer, appId) {
    if (title.totalAchievements !== undefined) return title;
    const details = readSavedXboxNetworkProgress(appId, viewer)?.model;
    if (details === undefined || details.nTotal === 0 || details.nTotal < (title.earnedAchievements ?? 0)) return title;
    return { ...title, earnedAchievements: Math.max(details.nAchieved, title.earnedAchievements ?? 0), totalAchievements: details.nTotal };
  },
};

export function DeckyXboxNetworkProfile({ account, ...props }: Omit<
  ComponentProps<typeof DeckyNetworkProfile<XboxNetworkTitle, XboxNetworkTitleSystem>>, "name" | "source" | "accountId"
> & { readonly account: XboxNetworkAccount }): JSX.Element {
  return <DeckyNetworkProfile profileIcon={<XboxNetworkSymbol size={32} />} {...props} accountId={account.id} name={account.gamertag} source={{
    ...xboxSource,
    getTotals: (games, system) => getXboxNetworkProfileGamerscore(games) ?? (system === "all" ? { earned: account.gamerscore } : {}),
  }} />;
}
