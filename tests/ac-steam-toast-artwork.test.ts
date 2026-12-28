import assert from "node:assert/strict";
import test from "node:test";
import { loadLocalComponent } from "./helpers/render-decky-component";

import { watchSteamHero, type SteamAchievementHeroArtworkSource } from "../src/platform/decky/decky-steam-game-artwork";

const custom = "https://steamloopback.host/custom/42_hero.png";
const modern = "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/42/hash/library_hero.jpg";

async function preview(enabled: boolean, style = "", extra = {}) {
  let toast: any;
  const { exports: plugin } = loadLocalComponent("src/platform/decky/decky-steam-achievement-toast.tsx", {
    "@decky/api": { toaster: { toast: (input: unknown) => { toast = input; } } },
    "./decky-milestone-labels": {
      markKind: (award: any) => award.completed ? "completed" : award.kind,
      milestoneSymbols: { completed: { color: "#e6ecfa" } }, milestoneTitle: () => "100%",
    },
    "./ac-milestone-symbol": { MilestoneToastBadge: "badge" },
    "./decky-steam-achievement-toast-runtime": { readSteamAchievementSoundSetting: () => "disabled" },
    "./decky-steam-achievement-toast-audio": { resolveSteamAchievementToastSound: async () => undefined },
    "./decky-settings": { readDeckySettings: () => ({ steamAchievementToast: { style }, steamToastBackdrop: enabled }) },
    "./providers/emulator-achievement-toast": { emulatorToastDurationMs: 4000, emulatorToastGapMs: 200 },
    "./providers/emulator-toast-presentation": {
      createEmulatorToastPlayback: () => undefined, getEmulatorToastLayout: () => ({}),
      emulatorToastSoundOptions: () => ({}), EmulatorToastHeading: () => null,
    },
    "./providers/emulator-toast-styles": { rareToastEnabled: () => false, toastHeading: (title: string) => title,
      showConsoleStyleAchievementToast: () => undefined },
    "./decky-qam-design-icon": { DeckyQamDesignIcon: () => null },
    "./native-localization": { nativeSteamText: (key: string) => key },
  });
  await plugin.showSteamAchievement({ appId: 42, game: "Test", title: "Test achievement", ...extra }, () => true);
  return toast;
}

test("Steam pop-up uses the Library hero selection instead of one unverified CDN URL", async () => {
  const toast = await preview(true);
  assert.match(toast.className, /ac-steam-art-42/u);
  assert.doesNotMatch(toast.title.props.css, /background:\s*url\(.*library_hero/u);
  assert.ok(toast.body.props.children.some((item: any) => item?.props?.appId === 42));
});

test("disabling the backdrop and using a console toast both bypass hero loading", async () => {
  const plain = await preview(false);
  assert.doesNotMatch(plain.className, /ac-steam-art-/u);
  assert.equal(plain.body.props.children.some((item: any) => item?.props?.appId === 42), false);
  assert.equal(await preview(true, "ps3"), undefined);
});

test("custom Steam hero beats the hashed Library URL, including after a delayed app-data update", () => {
  let hero: string | undefined;
  let overview: { appid: number; app_type: number } | null = null;
  let notify = () => {};
  let disposed = false;
  const seen: (readonly SteamAchievementHeroArtworkSource[])[] = [];
  const stop = watchSteamHero({
    appStore: {
      GetAppOverviewByAppID: () => overview,
      GetCustomHeroImageURLs: () => hero ? [hero, hero] : [],
    },
    appDetailsStore: {
      GetHeroImage: () => ({ strHeroURL: modern }),
      RegisterForAppData: (_, changed) => { notify = changed; return { unregister: () => { disposed = true; } }; },
    },
  }, 42, items => seen.push(items), "toast");
  assert.match(seen[0]![0]!.url, /42\/library_hero\.jpg$/u);
  overview = { appid: 42, app_type: 1 };
  hero = custom;
  notify();
  notify();
  assert.equal(seen.length, 2);
  assert.deepEqual(seen[1]?.slice(0, 2), [{ url: custom, custom: true }, { url: modern, custom: false }]);
  assert.match(seen[1]!.at(-1)!.url, /42\/header\.jpg$/u);
  hero = undefined;
  notify();
  assert.equal(seen[2]?.[0]?.url, modern);
  stop();
  hero = custom;
  notify();
  assert.equal(seen.length, 3);
  assert.equal(disposed, true);
});

test("broken or missing Steam artwork APIs preserve other sources and the header fallback", () => {
  const sources: string[] = [];
  const broken = () => { throw Error("not available"); };
  const dispose = watchSteamHero({
    appStore: { GetAppOverviewByAppID: () => ({ appid: 42, app_type: 1 }), GetCustomHeroImageURLs: broken },
    appDetailsStore: {
      GetHeroImage: broken, GetAppDetails: () => ({ libraryAssets: { strHeroURL: modern } }),
      GetHeroImages: () => ({ rgHeroImages: [modern, "https://example.test/hero-alt.jpg"] }),
      RegisterForAppData: broken,
    },
  }, 42, list => sources.push(...list.map(s => s.url)), "toast");
  assert.equal(sources[0], modern);
  assert.equal(sources[1], "https://example.test/hero-alt.jpg");
  assert.equal(sources.length, 4);
  dispose();
});

test("completion notifications accent the actual achievement image and leave fallback art alone", async () => {
  const milestone = { kind: "streak", count: 1, completed: true };
  const earned = await preview(true, "", { art: "badge.png", milestone });
  assert.match(earned.className, /ac-mile-completed/u);
  assert.match(earned.title.props.css, /--ac-toast-accent:#e6ecfa/u);
  assert.equal(earned.logo.props.children.at(-1).props.kind, "completed");
  for (const extra of [{ milestone }, { art: "badge.png" }]) {
    const plain = await preview(true, "", extra);
    assert.ok(!plain.logo.props.children.some((item: any) => item?.type === "badge"));
  }
});
