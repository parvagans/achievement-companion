import type { XboxNetworkTitle } from "./projection";
import type { NetworkProfileReturn } from "../network-profile-model";

export const xboxNetworkSystems = ["all", "xbox-360", "xbox-one", "xbox-series", "pc", "other"] as const;
export type XboxNetworkSystem = typeof xboxNetworkSystems[number];
type XboxNetworkTitleSystem = Exclude<XboxNetworkSystem, "all">;

export type XboxNetworkProfileReturn = NetworkProfileReturn<XboxNetworkTitleSystem>;

const deviceSystems: Readonly<Record<string, XboxNetworkTitleSystem>> = {
  xbox360: "xbox-360", x360: "xbox-360",
  xboxone: "xbox-one", durango: "xbox-one",
  scarlett: "xbox-series", xboxseries: "xbox-series", xboxseriesxs: "xbox-series", xboxseriesx: "xbox-series", xboxseriess: "xbox-series",
  pc: "pc", win32: "pc", windows: "pc", windowsonecore: "pc", windowsdesktop: "pc", windows8: "pc", windows10: "pc", gfwl: "pc",
};

export function getXboxNetworkTitleSystems(title: XboxNetworkTitle): readonly XboxNetworkTitleSystem[] {
  const systems = new Set<XboxNetworkTitleSystem>();
  for (const device of title.platforms) {
    const key = device.toLowerCase().replace(/[^a-z0-9]/gu, "");
    const system = Object.hasOwn(deviceSystems, key) ? deviceSystems[key] : undefined;
    if (system !== undefined) systems.add(system);
  }
  // Some backward-compatible titles report the host console and the original generation.
  if (systems.has("xbox-360")) return ["xbox-360"];
  return systems.size > 0 ? [...systems] : ["other"];
}

export function getXboxNetworkProfileGamerscore(titles: readonly XboxNetworkTitle[]): { earned: number; total: number } | undefined {
  let earned = 0;
  let total = 0;
  if (titles.length === 0) return undefined;
  for (const title of titles) {
    const { earnedGamerscore, totalGamerscore } = title;
    if (earnedGamerscore === undefined || totalGamerscore === undefined || earnedGamerscore > totalGamerscore) return undefined;
    earned += earnedGamerscore;
    total += totalGamerscore;
    if (!Number.isSafeInteger(earned) || !Number.isSafeInteger(total)) return undefined;
  }
  return { earned, total };
}
