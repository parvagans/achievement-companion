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
