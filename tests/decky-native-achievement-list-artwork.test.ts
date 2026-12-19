import assert from "node:assert/strict";
import test from "node:test";
import { observeNativeAchievementArtwork } from "../src/platform/decky/decky-native-achievement-list-artwork";
import { NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "../src/platform/decky/decky-native-steam-achievement-conversion";
import { xeniaGrayscaleIconUrl } from "../src/platform/decky/providers/xenia/grayscale-artwork";

const appId = 2_424_415_519;
const cachePath = `/clientassets/achievements/${appId}/`;
const cache = `https://steamloopback.host${cachePath}`;
const locked = "data-ac-native-list-art-locked";
const badge = "data:image/png;base64,AAAA";
const grayscaleBadge = xeniaGrayscaleIconUrl(badge);
const gogIcon = "https://images.gog.com/title-gac_60.jpg";
const steamIcon = `${cache}99595a01c7e5d7d96f730821e8c8c56ef65e4f54.jpg`;

interface HostFiber {
  memoizedProps?: Record<string, unknown>;
  return?: HostFiber;
  alternate?: HostFiber;
}

function makeImage(api_name: string, unlocked: boolean, icon_achieved: string, icon_unachieved: string, src: string) {
  const attributes = new Map([["src", src]]);
  const memoizedProps = { achievement: { api_name, icon_achieved, icon_unachieved }, unlocked };
  return {
    __reactFiber$test: { return: { memoizedProps } } as HostFiber,
    __reactProps$test: undefined as Record<string, unknown> | undefined,
    memoizedProps,
    getAttribute: (name: string) => attributes.get(name) ?? null,
    setAttribute: (name: string, value: string) => void attributes.set(name, value),
    removeAttribute: (name: string) => void attributes.delete(name),
    toggleAttribute(name: string, force: boolean) { if (force) attributes.set(name, ""); else attributes.delete(name); },
    nodeType: 1,
    tagName: "IMG",
    closest: (): object | null => null,
  };
}

function makeRow(images: ReturnType<typeof makeImage>[]) {
  let queries = 0;
  const row = { nodeType: 1, matches: () => true, querySelectorAll: () => { queries += 1; return images; },
    closest: (): object => row, get queries() { return queries; } };
  for (const image of images) image.closest = () => row;
  return row;
}

test("only this app's mounted provider icons recover from the Steam offline path rewrite", () => {
  const earned = makeImage("xenia:1", true, cachePath + badge, NATIVE_HIDDEN_ACHIEVEMENT_ICON, cachePath + badge);
  const cloud = makeImage("gog:1", false, "", cachePath + gogIcon, cache + gogIcon);
  const hidden = makeImage("psn:2", false, gogIcon, NATIVE_HIDDEN_ACHIEVEMENT_ICON, cache + NATIVE_HIDDEN_ACHIEVEMENT_ICON);
  const grayscale = makeImage("xenia:2", false, badge, cachePath + grayscaleBadge, cachePath + grayscaleBadge);
  const native = makeImage("NativeSteamAchievement", true, "99595a01c7e5d7d96f730821e8c8c56ef65e4f54.jpg", "", steamIcon);
  const wrongApp = makeImage("gog:3", true, gogIcon, "", `https://steamloopback.host/clientassets/achievements/99/${gogIcon}`);
  const wrongIcon = makeImage("gog:4", true, gogIcon, "", cache + badge);
  const unsafe = makeImage("gog:5", true, "data:text/html,hi", "", cache + "data:text/html,hi");
  const untrustedWrapper = xeniaGrayscaleIconUrl("https://example.test/untrusted.png");
  const unsafeGrayscale = makeImage("xenia:3", false, "", untrustedWrapper, cache + untrustedWrapper);
  const unrelatedGrayscale = makeImage("gog:7", false, "", grayscaleBadge, cache + grayscaleBadge);
  const unmodifiedImages = [native, wrongApp, wrongIcon, unsafe, unsafeGrayscale, unrelatedGrayscale];
  const unmodified = unmodifiedImages.map(image => image.getAttribute("src"));
  const images = [earned, cloud, hidden, grayscale, ...unmodifiedImages];
  const mountedRow = makeRow(images);
  let shortcut = false;
  let schedule: (() => void) | undefined;
  let pending: (() => void) | undefined;
  const pane = {
    ownerDocument: { defaultView: {
      MutationObserver: class { observe() {} disconnect() {} },
      requestAnimationFrame: (fn: () => void) => { pending = fn; return 1; },
      cancelAnimationFrame: () => { pending = undefined; },
    } },
    contains: (element: ReturnType<typeof makeImage> | ReturnType<typeof makeRow>) =>
      element === mountedRow || images.some(image => image === element),
    querySelectorAll: () => [mountedRow],
    addEventListener() {},
    removeEventListener() {},
  } as unknown as HTMLElement;
  const stop = observeNativeAchievementArtwork(pane, appId, id => shortcut && id === appId,
    listener => { schedule = listener; return () => {}; });
  assert.equal(earned.getAttribute("src"), cachePath + badge);
  shortcut = true;
  schedule?.();
  pending?.();
  assert.equal(earned.getAttribute("src"), badge);
  assert.equal(earned.getAttribute(locked), null);
  assert.equal(cloud.getAttribute("src"), gogIcon);
  assert.equal(cloud.getAttribute(locked), "");
  assert.equal(hidden.getAttribute("src"), NATIVE_HIDDEN_ACHIEVEMENT_ICON);
  assert.equal(grayscale.getAttribute("src"), grayscaleBadge);
  assert.equal(grayscale.getAttribute(locked), "");
  assert.deepEqual(unmodifiedImages.map(image => image.getAttribute("src")), unmodified);

  // React commits the earned image props to an alternate without replacing the DOM node.
  const earnedGogIcon = "https://images.gog.com/title-gac_61.jpg";
  const committedHostProps = { src: cache + earnedGogIcon };
  cloud.__reactProps$test = committedHostProps;
  cloud.__reactFiber$test.alternate = { memoizedProps: committedHostProps, return: { memoizedProps: {
    achievement: { api_name: "gog:1", icon_achieved: earnedGogIcon, icon_unachieved: gogIcon }, unlocked: true,
  } } };
  cloud.setAttribute("src", cache + earnedGogIcon);
  schedule?.();
  pending?.();
  assert.equal(cloud.getAttribute("src"), earnedGogIcon);
  assert.equal(cloud.getAttribute(locked), null);

  cloud.__reactProps$test = undefined;
  cloud.memoizedProps.achievement = { api_name: "gog:6", icon_achieved: gogIcon, icon_unachieved: badge };
  cloud.setAttribute("src", cache + badge);
  schedule?.();
  pending?.();
  assert.equal(cloud.getAttribute("src"), badge);
  native.setAttribute("src", "steam-controlled-new.png");
  earned.setAttribute("src", "steam-controlled-replacement.png");
  stop();
  assert.equal(earned.getAttribute("src"), "steam-controlled-replacement.png");
  assert.equal(cloud.getAttribute("src"), cache + badge);
  assert.equal(cloud.getAttribute(locked), null);
  assert.equal(hidden.getAttribute("src"), cache + NATIVE_HIDDEN_ACHIEVEMENT_ICON);
  assert.equal(native.getAttribute("src"), "steam-controlled-new.png");
});

test("artwork changes only scan the touched virtual row and ignore their own cache repair", () => {
  const icon = "https://images.gog.com/a.jpg";
  const touched = makeImage("gog:1", false, icon, icon, "locked.png");
  const untouched = makeImage("gog:2", true, icon, icon, "earned.png");
  const rows = [makeRow([touched]), makeRow([untouched])];
  let mutations: ((records: MutationRecord[]) => void) | undefined;
  let pending: (() => void) | undefined;
  let paneScans = 0;
  const pane = {
    ownerDocument: { defaultView: {
      MutationObserver: class {
        constructor(callback: (records: MutationRecord[]) => void) { mutations = callback; }
        observe() {} disconnect() {}
      },
      requestAnimationFrame: (fn: () => void) => { pending = fn; return 1; },
      cancelAnimationFrame: () => { pending = undefined; },
    } },
    contains: (element: unknown) => [...rows, touched, untouched].some(node => node === element),
    querySelectorAll: () => { paneScans += 1; return rows; },
    addEventListener() {},
    removeEventListener() {},
  } as unknown as HTMLElement;
  const stop = observeNativeAchievementArtwork(pane, appId, () => true, () => () => {});
  assert.equal(paneScans, 1);
  assert.ok(touched.getAttribute(locked) !== null);
  touched.memoizedProps.unlocked = true;
  touched.setAttribute("src", cache + icon);
  const update = { type: "attributes", attributeName: "src", target: touched } as unknown as MutationRecord;
  mutations?.([update, update]);
  const run = pending;
  pending = undefined;
  run?.();
  assert.equal(touched.getAttribute("src"), icon);
  assert.equal(touched.getAttribute(locked), null);
  assert.equal(paneScans, 1);
  assert.deepEqual(rows.map(row => row.queries), [2, 1]);
  mutations?.([update]);
  assert.equal(pending, undefined);
  stop();
});

test("a failed native Steam icon retries its exact alternate source once", () => {
  const name = "99595a01c7e5d7d96f730821e8c8c56ef65e4f54.jpg";
  const cdn = "https://media.steampowered.com/steamcommunity/public/images/apps/" + appId + "/" + name;
  const earned = makeImage("Earned", true, name, "", cachePath + name);
  const other = makeImage("Other", true, name, "", "/clientassets/achievements/99/" + name);
  const row = makeRow([earned, other]);
  let listener: ((event: { target: unknown }) => void) | undefined;
  const pane = {
    ownerDocument: { defaultView: { MutationObserver: class { observe() {} disconnect() {} } } },
    contains: (element: unknown) => element === row || element === earned || element === other,
    querySelectorAll: () => [row],
    addEventListener(type: string, handler: typeof listener, capture: boolean) {
      assert.equal(type, "error");
      assert.equal(capture, true);
      listener = handler;
    },
    removeEventListener() { listener = undefined; },
  } as unknown as HTMLElement;
  const stop = observeNativeAchievementArtwork(pane, appId, () => false, () => () => {});
  assert.equal(earned.getAttribute("src"), cachePath + name);
  listener?.({ target: earned });
  assert.equal(earned.getAttribute("src"), cdn);
  listener?.({ target: earned });
  assert.equal(earned.getAttribute("src"), cdn);
  listener?.({ target: other });
  assert.equal(other.getAttribute("src"), "/clientassets/achievements/99/" + name);
  stop();
  assert.equal(earned.getAttribute("src"), cachePath + name);
  assert.equal(listener, undefined);
});

test("Your Stuff repairs shortcut carousel images across providers and preserves native placeholders", () => {
  const providers = ["ra", "rpcs3", "shadps4", "xenia", "psn", "xbox-network", "gog"];
  const images = providers.map(provider => {
    const icon = provider === "ra" ? "https://i.retroachievements.org/Badge/396364.png" : badge;
    return makeImage(`${provider}:test`, true, cachePath + icon, "", cache + icon);
  });
  const hidden = makeImage("psn:hidden", false, badge, NATIVE_HIDDEN_ACHIEVEMENT_ICON, "native-hidden.png");
  const media = makeImage("native-media", true, badge, "", cache + badge);
  const tiles = [...images, hidden, media].map(img => Object.assign(img, { matches: () => true, closest: () => img }));
  const pane = {
    ownerDocument: { defaultView: { MutationObserver: class { observe() {} disconnect() {} } } },
    contains: (element: unknown) => tiles.some(tile => tile === element),
    querySelectorAll: (selector: string) => { assert.equal(selector, "img"); return tiles; },
    addEventListener() {},
    removeEventListener() {},
  } as unknown as HTMLElement;
  const stop = observeNativeAchievementArtwork(pane, appId, () => true, () => () => {}, "your-stuff");
  assert.equal(tiles[0]?.getAttribute("src"), "https://i.retroachievements.org/Badge/396364.png");
  for (const tile of images.slice(1)) assert.equal(tile.getAttribute("src"), badge);
  assert.equal(hidden.getAttribute("src"), "native-hidden.png");
  assert.equal(media.getAttribute("src"), cache + badge);
  stop();
  for (const tile of images) assert.ok(tile.getAttribute("src")?.startsWith(cache));
});
