import type { ComponentProps } from "react";
import { getPsnProfileTotals, getPsnTitleSystems, psnSystems, type PsnSystem } from "../../../../providers/playstation/model";
import { DeckyNetworkProfile, type NetworkProfileReturn, type NetworkProfileSource } from "../network-profile";
import {
  readHiddenPsnTitles, readSavedPsnProfileTitles, readPsnLinkedShortcuts, readPsnPlayHistory, refreshPsnPlayHistory, refreshPsnProfileTitles, setPsnTitleHidden,
  subscribePsnBinding, type PsnAccount, type PsnProfileTitle,
} from "./library";
import { PsnPlayStationSymbol } from "./shortcut-controls";

export type PsnProfileReturn = NetworkProfileReturn<PsnSystem>;

const psnSource: NetworkProfileSource<PsnProfileTitle, PsnSystem> = {
  kind: "psn",
  label: "psnProfileProvider",
  loadGameError: "psnLoadFailed",
  scoreSort: "trophies",
  playHistory: { read: readPsnPlayHistory, refresh: refreshPsnPlayHistory },
  systems: psnSystems,
  systemLabels: { PS3: "emulatorToastPs3", PS4: "emulatorToastPs4", PS5: "psnProfilePs5",
    PSVITA: "psnProfileVita", PSPC: "psnProfilePc", other: "xboxNetworkSystemOther" },
  getSystems: getPsnTitleSystems,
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
  getTotals: getPsnProfileTotals,
};

export function DeckyPsnProfile({ account, ...props }: Omit<
  ComponentProps<typeof DeckyNetworkProfile<PsnProfileTitle, PsnSystem>>, "name" | "profileIcon" | "source" | "accountId"
> & { readonly account: PsnAccount }): JSX.Element {
  return <DeckyNetworkProfile {...props} accountId={account.id} name={account.onlineId}
    profileIcon={<PsnPlayStationSymbol size={36} />} source={psnSource} />;
}
