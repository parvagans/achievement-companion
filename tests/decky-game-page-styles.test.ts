import assert from "node:assert/strict";
import test from "node:test";
import { loadLocalComponent } from "./helpers/render-decky-component";
import { reconcileLibraryProgress, publishLibraryProgress, readLibraryProgress } from "../src/platform/decky/decky-native-library-progress";
import type { NativeRetroAchievementsProjection } from "../src/platform/decky/decky-native-retroachievements-projection";

test("verified zero after reset overrides stale 8/71 only for the same base game", () => {
  const cached = { status:"ready", provider:"retroachievements", source:"cache", appId:"123", gameId:"4",
    earned:8, total:71, completionStatus:"beaten" } as const;
  const detail = { appId:"123", raGameId:"4", earned:0, total:71 } as NativeRetroAchievementsProjection;
  const release = publishLibraryProgress(detail);
  assert.deepEqual(reconcileLibraryProgress(cached, readLibraryProgress("123")),
    { ...cached, earned:0, completionStatus:"in-progress" });
  for (const change of [{ appId:"321" }, { raGameId:"5" }, { total:20 }]) {
    assert.equal(reconcileLibraryProgress(cached, { ...detail, ...change }), cached);
  }
  release();
  assert.equal(readLibraryProgress("123"), undefined);
});

test("page follows console by default and global settings preserve console choices", () => {
  const saved = new Map<string,string>();
  const load = () => loadLocalComponent("src/platform/decky/decky-native-console-style-preference.ts", {
    "./storage": {
      readDeckyStorageText: (key:string) => saved.get(key),
      writeDeckyStorageTextPreservingExisting: (key:string,value:string) => saved.set(key,value),
    },
  }).exports;
  const prefs = load();
  const n64 = prefs.createNativeConsoleStylePreference("n64","n64");
  assert.equal(n64.readGamePage(),true);
  n64.set(false);
  assert.equal(n64.readGamePage(),false);
  prefs.matchGamePage.set(false);
  assert.equal(n64.readGamePage(),true);
  prefs.gamePageStyles.set(false);
  assert.equal(n64.readGamePage(),false);
  n64.set(true);
  prefs.achievementStyles.set(false);
  assert.equal(n64.read(),false);
  prefs.achievementStyles.set(true);
  assert.equal(n64.read(),true);
  assert.equal(load().createNativeConsoleStylePreference("n64","n64").readGamePage(),false);
});

test("library D-pad transfers play once per move and stay silent on edges, activation and failed focus", () => {
  const sounds: unknown[] = [];
  let accepted = true;
  const { exports } = loadLocalComponent("src/platform/decky/decky-library-focus.ts", {
    "./decky-steam-gamepad-focus": { takeDeckySteamGamepadFocus: () => accepted },
    "./decky-steam-navigation-sound": { playDeckySteamNavigationSound: (owner: unknown) => sounds.push(owner) },
  });
  const ownerDocument = {};
  const source = {};
  const target = { ownerDocument, contains: (node: unknown) => node === source };
  const event = { type: "vgp_ondirection", target: {} };
  assert.equal(exports.moveLibraryFocus(event, target), true);
  assert.equal(exports.moveLibraryFocus({ ...event, target: source }, target), true);
  assert.equal(exports.moveLibraryFocus({ ...event, type: "vgp_onbuttondown" }, target), true);
  assert.equal(exports.moveLibraryFocus({ ...event, defaultPrevented: true }, target), false);
  accepted = false;
  assert.equal(exports.moveLibraryFocus(event, target), false);
  assert.deepEqual(sounds, [ownerDocument]);
});

test("PlayStation game pages use the emulator or the linked trophy platform", async () => {
  const { resolveGamePageStyle, gamePageCss } = await import("../src/platform/decky/decky-native-game-page-style");
  assert.equal(resolveGamePageStyle("rpcs3"), "ps3");
  assert.equal(resolveGamePageStyle("shadps4"), "ps4");
  for (const platform of ["ps3", "ps4", "ps5"] as const) {
    assert.equal(resolveGamePageStyle("psn:" + platform.toUpperCase()), platform);
    assert.equal(resolveGamePageStyle("psn:shared", undefined, platform), platform);
    const css = gamePageCss[platform];
    assert.ok(css.includes('data-ac-game-page-style="' + platform + '"'));
    assert.match(css, /data-ac-native-local-activity/);
    assert.match(css, /data-ac-game-page-rail/);
    assert.match(css, /ac-game-info/);
    assert.doesNotMatch(css, /undefined/);
  }
  assert.equal(resolveGamePageStyle("psn:PS5", undefined, "ps4"), "ps5");
  for (const system of ["psn:shared", "psn:PSVITA", undefined]) {
    assert.equal(resolveGamePageStyle(system), undefined);
  }
  assert.equal(resolveGamePageStyle("retroachievements:2"), "n64");
});

test("PS2 uses the verified RA system, falling back to the projection only without a system", async () => {
  const { resolveGamePageStyle, gamePageCss } = await import("../src/platform/decky/decky-native-game-page-style");
  assert.equal(resolveGamePageStyle("retroachievements:21"), "ps2");
  assert.equal(resolveGamePageStyle(undefined, "ps2"), "ps2");
  assert.equal(resolveGamePageStyle("retroachievements:2", "ps2"), "n64");
  assert.equal(resolveGamePageStyle("retroachievements:12", "ps2"), "ps1");
  assert.equal(resolveGamePageStyle("psn:PS4", "ps2"), "ps4");
  for (const selector of ["data-achievement-companion-ra-activity", "ac-native-up-next", "data-ac-game-page-rail",
    "data-achievement-companion-native-community", "ac-game-info"]) assert.ok(gamePageCss.ps2.includes(selector));
  assert.doesNotMatch(gamePageCss.ps2, /undefined/);
});

test("Your Stuff uses each achievement theme for the Steam grid, legacy bar and focused tile", async () => {
  const { gamePageCss } = await import("../src/platform/decky/decky-native-game-page-style");
  const { achievementFocus, achievementMeter } = await import("../src/platform/decky/decky-native-rail-themes");
  for (const platform of ["n64", "ps2", "ps3", "ps4", "ps5", "blades"] as const) {
    const css = gamePageCss[platform];
    assert.ok(css.includes(achievementMeter[platform]));
    assert.ok(css.includes(achievementFocus[platform]));
    assert.ok(css.includes('[data-ac-game-page-rail] > .Panel > div:not(.Panel)'));
    assert.ok(css.includes('[role="listitem"] > [role="button"]:not(.gpfocus)'));
    assert.ok(css.includes('[style*="--grid-columns:"]'));
    assert.ok(css.includes('[role="progressbar"]'));
    assert.ok(css.includes('[data-ac-game-page-rail] [role="listitem"] > [role="button"].gpfocus'));
    assert.doesNotMatch(css, /grid-template-columns:|--grid-columns:\s*\d/);
  }
});

test("Blades follows Xenia only, including when a network game is also an Xbox 360 title", async () => {
  const { resolveGamePageStyle, gamePageCss } = await import("../src/platform/decky/decky-native-game-page-style");
  assert.equal(resolveGamePageStyle("xenia"), "blades");
  for (const system of ["xbox-network:Xbox360", "xbox-network:XboxOne", "xbox-network:PC+XboxOne"]) {
    assert.equal(resolveGamePageStyle(system), "xboxNetwork");
  }
  assert.ok(gamePageCss.blades.includes('data-ac-game-page-style="blades"'));
  for (const selector of ["data-ac-native-local-activity", "data-ac-game-page-rail", "ac-game-info"]) {
    assert.ok(gamePageCss.blades.includes(selector));
  }
});

test("Steam tab and panel IDs resolve across current and legacy React prefixes", async () => {
  const { libraryTabId } = await import("../src/platform/decky/decky-native-library-tab-id");
  for (const prefix of ["«r21h»", ":r12:"]) {
    for (const tab of ["WhatsNew", "YourStuff", "Community", "GameInfo"]) {
      assert.equal(libraryTabId(prefix + tab), tab);
      assert.equal(libraryTabId(prefix + tab + "_Content", true), tab);
      assert.equal(libraryTabId(prefix + tab, true), undefined);
    }
  }
});

test("retro game pages include provider panels and styled achievement rails", async () => {
  const { resolveGamePageStyle, gamePageCss } = await import("../src/platform/decky/decky-native-game-page-style");
  for (const [id, style] of [[18,"nds"], [41,"psp"], [1,"genesis"], [19,"wii"], [4,"gb"], [7,"nes"], [12,"ps1"], [16,"gamecube"], [3,"snes"], [5,"gba"], [6,"gbc"], [40,"dreamcast"]] as const) {
    assert.equal(resolveGamePageStyle("retroachievements:" + id), style);
    assert.equal(resolveGamePageStyle(undefined, style), style);
    const css = gamePageCss[style];
    assert.doesNotMatch(css, /undefined/);
    for (const part of ["ac-game-info","data-ac-game-page-rail","data-achievement-companion-native-community",
      "ac-native-up-next", "data-achievement-companion-ra-activity", "--ac-hero-fill:", "--ac-row-edge:"]) {
      assert.ok(css.includes(part), style + " " + part);
    }
  }
});

test("every page theme shares focused tile artwork across Activity and Your Stuff", async () => {
  const { gamePageCss } = await import("../src/platform/decky/decky-native-game-page-style");
  for (const [platform, css] of Object.entries(gamePageCss)) {
    const activity = '[data-ac-game-page-style="' + platform + '"] :is([data-achievement-companion-ra-activity], [data-ac-native-local-activity])';
    const selector = '[role="button"].gpfocus, ' + activity + ' [role="link"]:is(.gpfocus, [data-ac-activity-focus]))';
    assert.ok(css.includes(selector + " {"), platform);
    assert.ok(css.includes(selector + "::after"), platform);
    if (platform === "n64" || platform === "ps2") assert.ok(css.includes(selector + "::before"), platform);
  }
});

test("Steam, GOG and Xbox Network share their achievement meters with game pages", async () => {
  const { resolveGamePageStyle, gamePageCss } = await import("../src/platform/decky/decky-native-game-page-style");
  const { achievementMeter, serviceBackdrops } = await import("../src/platform/decky/decky-native-rail-themes");
  for (const [system, style] of [["steam","steam"], ["gog","gog"], ["xbox-network:Xbox360","xboxNetwork"]] as const) {
    assert.equal(resolveGamePageStyle(system), style);
    assert.ok(gamePageCss[style].includes(achievementMeter[style]));
    assert.ok(gamePageCss[style].includes(serviceBackdrops[style]));
    assert.doesNotMatch(gamePageCss[style], /undefined/);
  }
  assert.match(gamePageCss.steam, /WhatsNew_Content/);
  assert.match(gamePageCss.steam, /Community_Content/);
  assert.match(gamePageCss.steam, /YourStuff_Content/);
  assert.match(gamePageCss.steam, /GameInfo_Content/);
  assert.match(gamePageCss.steam, /data-ac-steam-features/);
});

test("Game Info follows section boundaries and uses the available reading height", async () => {
  const { gameInfoStep } = await import("../src/platform/decky/decky-game-info-navigation");
  assert.equal(gameInfoStep(400, 900, [120, 230, 300, 340]), 300);
  assert.equal(gameInfoStep(400, 900, []), 312);
  assert.equal(gameInfoStep(800, 900, []), 624);
  assert.equal(gameInfoStep(400, 85, [35]), 85);
  assert.equal(gameInfoStep(400, 1, []), 0);
});

test("game pages bound reflected art without clipping scrolling panels, and Steam insets native recaps and headings", async () => {
  const { gamePageCss } = await import("../src/platform/decky/decky-native-game-page-style");
  for (const [platform, css] of Object.entries(gamePageCss)) {
    assert.match(css, /:first-child :has\(> canvas ~ canvas\) \{\s*overflow: clip;/u, platform);
  }
  assert.ok(gamePageCss.steam.includes('> .Panel.Focusable:not([role]):has(> .Panel [role="list"])'));
  assert.ok(gamePageCss.steam.includes("padding: 10px 12px 12px"));
  assert.ok(gamePageCss.steam.includes("> div:nth-last-child(2)"));
});
