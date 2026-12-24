import { buildAchievementQueries } from "../src/platform/decky/decky-native-steam-achievement-queries";
import { xeniaNativeAchievementQueryAdapter } from "../src/platform/decky/providers/xenia/native-projection";
import { rpcs3NativeAchievementQueryAdapter } from "../src/platform/decky/providers/rpcs3/native-projection";
import { shadPs4NativeAchievementQueryAdapter } from "../src/platform/decky/providers/shadps4/native-projection";
import assert from "node:assert/strict";
import test from "node:test";
import { components } from "./helpers/decky-component-declarations";
import { formatNativeSteamPercent, nativeSteamText } from "../src/platform/decky/native-localization";

test("local rarity uses exact set and title IDs, excludes concealed rows and shares pending requests", async () => {
  const calls: string[] = [];
  let connected = true;
  let reconnect = false;
  const account = () => connected ? { id: "profile" } : undefined;
  const { enrichLocalRates, warmToastRates, toastRate, parseEmulatorRates, canReadEmulatorRates } = await components("providers/emulator-rarity.ts",
    ["canReadEmulatorRates", "cache", "lookup", "parseEmulatorRates", "warmToastRates", "toastRate", "enrichLocalRates"], {
      psnNeedsReconnect: () => reconnect, xboxNetworkNeedsReconnect: () => reconnect,
      readPsnAccount: account, readXboxNetworkAccount: account,
      sony: async (_viewer: string, _profile: string, set: string) => {
        calls.push(set);
        return [{ trophyId: 1, trophyEarnedRate: set === "NPWR12345_00" ? "2.3" : "29" }];
      },
      xbox: async (_viewer: string, _profile: string, id: string) => {
        calls.push(id);
        return [{ id: "1", rarityPercent: 9.9 }];
      },
    });
  const primary = { strID: "rpcs3:NPWR12345_00:1" };
  const secondary = { strID: "shadps4:NPWR23456_00:1" };
  const secret = { ...secondary, bHidden: true };
  const xbox = { strID: "xenia:4D53085B:1" };
  let updates = 0;
  warmToastRates("viewer", [{ id: "NPWR12345_00:1" }]);
  enrichLocalRates("viewer", { vecHighlight: [primary, secondary], vecUnachieved: [secret, xbox] }, () => updates++);
  assert.equal(toastRate("viewer", "NPWR12345_00:1"), undefined);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, ["NPWR12345_00", "NPWR23456_00", String(0x4D53085B)]);
  assert.equal(updates, 3);
  assert.equal(Reflect.get(primary, "flAchieved"), 2.3);
  assert.equal(Reflect.get(secondary, "flAchieved"), 29);
  assert.equal(Reflect.get(secret, "flAchieved"), undefined);
  assert.equal(Reflect.get(xbox, "flAchieved"), 9.9);
  assert.equal(toastRate("viewer", 1, "4D53085B"), 9.9);
  assert.equal(toastRate("viewer", "NPWR12345_00:5"), undefined);
  reconnect = true;
  for (const system of ["xenia", "rpcs3", "shadps4"]) assert.equal(canReadEmulatorRates("viewer", system), false);
  assert.equal(canReadEmulatorRates("viewer", "steam"), true);
  assert.equal(toastRate("viewer", 1, "4D53085B"), undefined);
  reconnect = false;
  connected = false;
  assert.equal(toastRate("viewer", "NPWR12345_00:1"), undefined);
  assert.equal(parseEmulatorRates([{ id: "3", rarityPercent: 7 }, { id: "3", rarityPercent: 5 },
    { id: "4", rarityPercent: null }, { id: "6", rarityPercent: 101 }], false).size, 0);
});

test("rare toast labels and percentages localize without overriding completion", async () => {
  for (const locale of ["en", "de", "es", "pl", "ru"] as const) {
    const { toastHeading } = await components("providers/emulator-toast-styles.tsx", ["rareToastEnabled", "toastHeading"], {
      milestoneEnabled: () => true,
      t: (key: Parameters<typeof nativeSteamText>[0]) => nativeSteamText(key, undefined, locale),
      formatNativeSteamPercent: (value: number) => formatNativeSteamPercent(value, locale),
    });
    for (const trophy of [false, true]) {
      const expected = nativeSteamText(trophy ? "toastRareTrophy" : "toastRareAchievement", undefined, locale);
      assert.equal(toastHeading("original", 9.9, false, trophy), expected + " · " + formatNativeSteamPercent(.099, locale));
    }
    assert.match(toastHeading("original", 10, false), /^original · 10/u);
    assert.equal(toastHeading("original", undefined, false), "original");
    assert.equal(toastHeading("original", 1, true), "original");
  }
});

test("local Steam queries only publish matched percentages, using Steam's mapped row key", () => {
  for (const [strID, adapter] of [
    ["rpcs3:NPWR01234_00:1", rpcs3NativeAchievementQueryAdapter],
    ["shadps4:NPWR23456_00:1", shadPs4NativeAchievementQueryAdapter],
    ["xenia:4D53085B:1", xeniaNativeAchievementQueryAdapter],
  ] as const) {
    const row = { strID, strName: "Unlocked", strDescription: "", strImage: "", bHidden: false,
      bAchieved: true, rtUnlocked: 123, flMinProgress: 0, flCurrentProgress: 1, flMaxProgress: 1 };
    const queries = (rate?: number) => buildAchievementQueries(3456789012, "viewer", {
      vecHighlight: [rate === undefined ? row : { ...row, flAchieved: rate }],
      nAchieved: 1, nTotal: 1, vecAchievedHidden: [], vecUnachieved: [],
    }, [], adapter)?.find(entry => entry.queryKey[2] === "globalpercentages");
    assert.equal(queries(), undefined);
    assert.deepEqual(queries(8.7)?.value, { percentages: { [adapter.key(row, 0)!]: 8.7 } });
  }
});

test("a restored PSN profile can supply rates but a changed session cannot", async () => {
  const accounts = new Map<string, { id: string }>();
  const earned = [{ trophyId: 8, trophyEarnedRate: "1.5" }];
  const { fetchEmulatorRates } = await components("providers/playstation/library.ts", ["fetchEmulatorRates"], {
    accounts, readPsnAccount: () => ({ id: "same" }), psnNeedsReconnect: () => false,
    isPsnTitleId: () => true, request: async () => ({ status: "ok", data: { earned } }),
    reportAccountResult: () => {}, readPsnRecord: (value: unknown) => value,
  });
  assert.deepEqual(await fetchEmulatorRates("viewer", "same", "NPWR12345_00"), earned);
  const pending = fetchEmulatorRates("viewer", "same", "NPWR12345_00");
  accounts.set("viewer", { id: "same" });
  assert.equal(await pending, undefined);
});
