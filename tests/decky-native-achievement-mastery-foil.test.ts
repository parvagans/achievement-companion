import assert from "node:assert/strict";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  NativeAchievementMasteryFoil, observeNativeCompletionArtwork,
} from "../src/platform/decky/decky-native-achievement-mastery-foil";
import type { NativeAchievementHeroHost } from "../src/platform/decky/decky-native-achievement-hero-host";
import type { NativeSteamAchievements } from "../src/platform/decky/decky-native-steam-achievement-types";

const appid = 3_537_628_265;
const steamid = "76561198000000000";
const icon = "https://i.retroachievements.org/Badge/396306.png";
const models = [{
  nTotal: 1, nAchieved: 1, vecAchievedHidden: [], vecHighlight: [{ strID: "ra:7", bAchieved: true, strImage: icon }],
}];

function SteamCompletion({ appid, steamid, groupid, className, backgroundClassName }: {
  appid: number; steamid: string; groupid?: number; className: string; backgroundClassName?: string;
}) {
  const completion = { isCompleted: true, icon_achieved: icon };
  const dlcRatio = groupid === undefined ? 0 : 1;
  return completion.isCompleted && React.createElement("section", { className, "data-app": appid, "data-viewer": steamid,
    "data-dlc": dlcRatio, "data-native-background": backgroundClassName },
  React.createElement("img", { src: completion.icon_achieved }));
}

function LegacyCompletion({ appid, steamid, className }: { appid: number; steamid: string; className: string }) {
  const { isCompleted, CompletionBackgroundContainer } = { isCompleted: true, CompletionBackgroundContainer: "legacy" };
  return isCompleted && React.createElement("section", { className, "data-app": appid, "data-viewer": steamid,
    "data-native-background": CompletionBackgroundContainer });
}

function host({
  renderer, rendererApp = appid, groupid, withIdentity = true,
}: {
  renderer?: typeof SteamCompletion | typeof LegacyCompletion; rendererApp?: number; groupid?: number; withIdentity?: boolean;
} = {}) {
  const hero = { querySelector: () => renderer === undefined ? null : { __reactFiber$test: {
    type: renderer, memoizedProps: { appid: rendererApp, steamid, groupid, className: "native-class", backgroundClassName: "native-fade" },
  } }, __reactFiber$test: withIdentity ? { memoizedProps: { value: { appid, targetsteamid: steamid, showGlobalRate: true } } } : undefined };
  return { header: hero, pane: {} };
}

function withDecky(dfl: object, check: () => void): void {
  const original = Object.getOwnPropertyDescriptor(globalThis, "DFL");
  Object.defineProperty(globalThis, "DFL", { configurable: true, value: dfl });
  try { check(); }
  finally {
    if (original === undefined) Reflect.deleteProperty(globalThis, "DFL");
    else Object.defineProperty(globalThis, "DFL", original);
  }
}

function markup(currentHost: ReturnType<typeof host>): string {
  return renderToStaticMarkup(React.createElement(NativeAchievementMasteryFoil, { host: currentHost as unknown as NativeAchievementHeroHost,
    models: models as unknown as readonly NativeSteamAchievements[] }));
}

test("the modern library theme reuses the visible title's native renderer and gradient", () => {
  withDecky({ findModule: () => undefined, findVar: () => { throw new Error("The stock renderer is mounted"); } }, () => {
    const result = markup(host({ renderer: SteamCompletion }));
    assert.match(result, /ac-native-mastery-foil-native native-class/u);
    assert.match(result, /data-native-background="native-fade"/u);
    assert.match(result, new RegExp(`data-app="${appid}" data-viewer="${steamid}"`, "u"));
    assert.doesNotMatch(result, /ac-native-mastery-foil-static/u);
  });
});

test("compact overlay uses Steam's callable renderer only with its own verified app and viewer", () => {
  withDecky({ findModule: () => undefined, findVar: (filter: (value: unknown) => boolean) => {
    assert.equal(filter(SteamCompletion), true);
    assert.equal(filter(LegacyCompletion), false);
    return SteamCompletion;
  } }, () => {
    for (const scopedHost of [host(), host({ renderer: SteamCompletion, rendererApp: 17 }), host({ renderer: SteamCompletion, groupid: 4 })]) {
      const result = markup(scopedHost);
      assert.match(result, /ac-native-mastery-foil-native/u);
      assert.doesNotMatch(result, /native-fade|ac-native-mastery-foil-static/u);
      assert.match(result, new RegExp(`data-app="${appid}" data-viewer="${steamid}"`, "u"));
    }
    assert.match(markup(host({ withIdentity: false })), /ac-native-mastery-foil-static/u);
  });
});

test("Your Stuff can mount the native completion renderer with its verified shortcut identity", () => {
  withDecky({ findModule: () => undefined, findVar: (filter: (value: unknown) => boolean) =>
    filter(SteamCompletion) ? SteamCompletion : undefined }, () => {
    const result = renderToStaticMarkup(React.createElement(NativeAchievementMasteryFoil, {
      identity: { appid, steamid }, models: models as unknown as readonly NativeSteamAchievements[],
    }));
    assert.match(result, /ac-native-mastery-foil-native/u);
    assert.match(result, new RegExp(`data-app="${appid}" data-viewer="${steamid}"`, "u"));
  });
});

test("legacy Steam completion uses the existing renderer and its completed CSS class", () => {
  const classes = {
    CompletionBackgroundContainer: "container", CompletionBackgroundLayer: "layer", CompletionBackgroundIcons: "icons",
    CompletionBackgroundIconsSurface: "surface", StarsBackground: "stars", Star: "star", AllGroupsCompleted: "complete",
  };
  withDecky({ findModule: (filter: (value: unknown) => boolean) => filter(classes) ? classes : undefined }, () => {
    assert.match(markup(host({ renderer: LegacyCompletion, withIdentity: false })), /ac-native-mastery-foil-native complete/u);
  });
});

test("mastery artwork recovery is limited to this shortcut and the actual earned badges", () => {
  const prefixed = (url: string, appId = appid) => `/clientassets/achievements/${appId}/${url}`;
  const safe = `https://steamloopback.host${prefixed(icon)}`;
  const unearned = prefixed("https://i.retroachievements.org/Badge/123.png");
  const wrongApp = prefixed(icon, 17);
  const untrusted = prefixed("https://example.com/Badge/396306.png");
  let changed: (() => void) | undefined;
  let disconnects = 0;
  const entries = [safe, unearned, wrongApp, untrusted].map(href => ({
    href,
    getAttribute(name: string) { assert.equal(name, "href"); return this.href; },
    setAttribute(name: string, value: string) { assert.equal(name, "href"); this.href = value; },
  }));
  const scope = {
    ownerDocument: { defaultView: { MutationObserver: class {
      constructor(update: () => void) { changed = update; }
      observe(_target: HTMLElement, options: MutationObserverInit) { assert.deepEqual(options.attributeFilter, ["href"]); }
      disconnect() { disconnects++; }
    } } },
    querySelectorAll: (selector: string) => { assert.equal(selector, "svg image[href]"); return entries; },
  };
  const stop = observeNativeCompletionArtwork(scope as unknown as HTMLElement, appid, [icon, "https://example.com/Badge/396306.png"]);
  assert.deepEqual(entries.map(row => row.href), [icon, unearned, wrongApp, untrusted]);
  entries[0]!.href = safe;
  changed?.();
  assert.equal(entries[0]!.href, icon);
  stop();
  assert.equal(disconnects, 1);
});
