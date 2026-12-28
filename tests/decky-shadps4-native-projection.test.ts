import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "../src/platform/decky/decky-native-steam-achievement-conversion";
import test from "node:test";
import { setDeckyBackendCallImplementationForTests } from "../src/platform/decky/decky-backend-bridge";
import { buildAchievementQueries } from "../src/platform/decky/decky-native-steam-achievement-queries";
import {
  loadDeckyShadPs4NativeProjection, shadPs4NativeAchievementQueryAdapter,
} from "../src/platform/decky/providers/shadps4/native-projection";
import { loadLocalComponent } from "./helpers/render-decky-component";

const appId = 3_400_000_042;
const viewer = "76561198000000000";
const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO9R5XkAAAAASUVORK5CYII=";
const platinum = { id: "NPWR12345_00:0", title: "Platinum earned", description: "Earn all base trophies.",
  grade: "platinum", hidden: false, unlocked: true, unlockedAt: 1_760_000_000, iconUrl: png };
const expansion = { ...platinum, id: "NPWR12345_00:127", title: "Expansion trophy", grade: "gold",
  unlocked: false, groupId: 0, groupTitle: "Expansion" };

function matched(trophies: readonly unknown[]) {
  return { status: "matched", appId, titleId: "CUSA98765", title: "A PS4 title", trophies };
}

test("PS4 projection uses selected verified data, earned art, and unique group keys", async (context) => {
  let payload: unknown = matched([platinum, expansion]);
  const responses: Array<{ method: string; params: unknown }> = [];
  setDeckyBackendCallImplementationForTests(async <T>(method: string, params: unknown) => {
    responses.push({ method, params });
    return payload as T;
  });
  context.after(() => setDeckyBackendCallImplementationForTests(undefined));
  const projection = await loadDeckyShadPs4NativeProjection(appId, viewer);
  assert.ok(projection);
  assert.deepEqual(responses, [{ method: "get_shadps4_shortcut_trophies", params: { appid: String(appId), steamId64: viewer } }]);
  assert.equal(projection.platinumEarned, true);
  assert.equal(projection.model.vecHighlight[0]?.strImage, png);
  assert.equal(projection.model.vecHighlight[0]?.strDescription, platinum.description);
  assert.equal(projection.model.vecHighlight[0]?.trophyGrade, "platinum");
  assert.equal(projection.model.vecUnachieved[0]?.trophyGrade, "gold");
  assert.equal(projection.model.vecHighlight[0]?.rtUnlocked, 1_760_000_000);
  assert.equal(projection.model.vecUnachieved[0]?.rtUnlocked, 0);
  assert.equal(projection.querySubsets[0]?.name, "Expansion");
  const query = buildAchievementQueries(appId, viewer, projection.queryBase, projection.querySubsets,
    shadPs4NativeAchievementQueryAdapter);
  assert.deepEqual(query?.map((entry) => entry.queryKey[2]), ["schema", "schema_v2", "user_achievements"]);

  for (const invalid of [
    { ...matched([platinum]), appId: appId + 1 },
    matched([platinum, platinum]),
    matched([{ ...expansion, id: "NPWR12345_00:128" }]),
    matched([{ ...platinum, iconUrl: "file:///tmp/trophy.png" }]),
    matched([]),
    { status: "unavailable" },
  ]) {
    payload = invalid;
    assert.equal(await loadDeckyShadPs4NativeProjection(appId, viewer), undefined);
  }
});

test("shadPS4 requests and accepts only the expected game title", async (context) => {
  const calls: unknown[] = [];
  setDeckyBackendCallImplementationForTests(async <T>(method: string, params: unknown) => {
    calls.push([method, params]);
    return matched([platinum]) as T;
  });
  context.after(() => setDeckyBackendCallImplementationForTests(undefined));
  const expectedTitleId = "CUSA98765";
  assert.equal((await loadDeckyShadPs4NativeProjection(appId, viewer, undefined, expectedTitleId))?.titleId, expectedTitleId);
  assert.equal(await loadDeckyShadPs4NativeProjection(appId, viewer, undefined, "CUSA98764"), undefined);
  assert.deepEqual(calls, [expectedTitleId, "CUSA98764"].map(expectedTitleId => ["get_shadps4_shortcut_trophies", {
    appid: String(appId), steamId64: viewer, expectedTitleId,
  }]));
});

test("the PS4 native list publishes prepared rows before enriching their icons", async (context) => {
  const calls: unknown[] = [];
  setDeckyBackendCallImplementationForTests(async <T>(method: string, params: { includeArtwork?: boolean }) => {
    calls.push([method, params]);
    return matched([params.includeArtwork === false ? { ...platinum, iconUrl: undefined } : platinum]) as T;
  });
  context.after(() => setDeckyBackendCallImplementationForTests(undefined));
  const { exports } = loadLocalComponent("src/platform/decky/providers/shadps4/library.ts", {
    "@decky/ui": { Navigation: {} },
    "../../decky-steam-gamepad-focus": {},
    "./native-projection": { loadDeckyShadPs4NativeProjection: () => assert.fail("native visit fetched rows again") },
  });
  const expectedTitleId = "CUSA98765";
  const prepared = await loadDeckyShadPs4NativeProjection(appId, viewer, undefined, expectedTitleId, false);
  assert.ok(prepared);
  assert.notEqual(prepared.model.vecHighlight[0]?.strImage, png);
  const changes: Array<typeof prepared> = [];
  const scope = { appId, viewer, identity: "PS4 shortcut", isCurrent: () => true };
  exports.loadDeckyShadPs4LibraryProjection(scope, (projection: typeof prepared) => changes.push(projection),
    prepared, () => loadDeckyShadPs4NativeProjection(appId, viewer, undefined, expectedTitleId));
  assert.equal(exports.readDeckyShadPs4LibraryProjection(appId), prepared);
  assert.deepEqual(changes, []);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(changes[0], prepared);
  assert.equal(changes[1]?.model.vecHighlight[0]?.strImage, png);
  assert.equal(exports.readDeckyShadPs4LibraryProjection(appId), changes[1]);
  assert.deepEqual(calls, [{ includeArtwork: false }, {}].map(extra => ["get_shadps4_shortcut_trophies", {
    appid: String(appId), steamId64: viewer, expectedTitleId, ...extra,
  }]));
});

test("a hidden PS4 trophy has native padlock art until the same trophy unlocks", async (context) => {
  const trophy = { ...platinum, hidden: true, unlocked: false, unlockedAt: undefined };
  let payload = matched([trophy]);
  setDeckyBackendCallImplementationForTests(async <T>() => payload as T);
  context.after(() => setDeckyBackendCallImplementationForTests(undefined));

  async function read() {
    const projection = await loadDeckyShadPs4NativeProjection(appId, viewer);
    assert.ok(projection);
    const query = buildAchievementQueries(appId, viewer, projection.queryBase, projection.querySubsets,
      shadPs4NativeAchievementQueryAdapter);
    assert.ok(query);
    const schema = query.find((entry) => entry.queryKey[2] === "schema")?.value as {
      groups: { achievements: { api_name: string; icon_achieved: string; icon_unachieved: string }[] }[];
    };
    return { projection, row: schema.groups[0]?.achievements[0] };
  }

  const locked = await read();
  assert.equal(locked.projection.model.vecUnachieved[0]?.strName, "Hidden Trophy");
  assert.equal(locked.projection.model.vecUnachieved[0]?.strDescription, "");
  assert.equal(locked.projection.model.vecUnachieved[0]?.trophyGrade, undefined);
  assert.equal(locked.projection.model.vecUnachieved[0]?.strImage, NATIVE_HIDDEN_ACHIEVEMENT_ICON);
  assert.equal(locked.row?.icon_achieved, NATIVE_HIDDEN_ACHIEVEMENT_ICON);
  assert.equal(locked.row?.icon_unachieved, NATIVE_HIDDEN_ACHIEVEMENT_ICON);
  assert.ok(!JSON.stringify(locked.row).includes(png));

  payload = matched([{ ...trophy, unlocked: true }]);
  const unlocked = await read();
  assert.equal(unlocked.row?.api_name, locked.row?.api_name);
  assert.equal(unlocked.projection.model.vecHighlight[0]?.strImage, png);
  assert.equal(unlocked.row?.icon_achieved, png);
  assert.equal(unlocked.row?.icon_unachieved, NATIVE_HIDDEN_ACHIEVEMENT_ICON);
});

test("all 1024 trophies from eight full PS4 sets reach Steam's native queries", async (context) => {
  const trophies = Array.from({ length: 8 }, (_, set) =>
    Array.from({ length: 128 }, (_, id) => ({
      ...platinum,
      id: `NPWR${12345 + set}_00:${id}`,
      setTitle: `Set ${set + 1}`,
      unlocked: id % 2 === 0,
      iconUrl: undefined,
    })),
  ).flat();
  let payload: unknown = matched(trophies);
  setDeckyBackendCallImplementationForTests(async <T>() => payload as T);
  context.after(() => setDeckyBackendCallImplementationForTests(undefined));
  const projection = await loadDeckyShadPs4NativeProjection(appId, viewer);
  assert.ok(projection);
  assert.equal(projection.model.nTotal, 1024);
  assert.equal(projection.model.nAchieved, 512);
  assert.deepEqual(projection.querySubsets.map((set) => set.model.nTotal), Array(7).fill(128));
  const query = buildAchievementQueries(appId, viewer, projection.queryBase, projection.querySubsets,
    shadPs4NativeAchievementQueryAdapter);
  assert.ok(query);
  const schema = query.find((entry) => entry.queryKey[2] === "schema")?.value as {
    groups: { achievements: unknown[] }[];
  };
  assert.deepEqual(schema.groups.map((set) => set.achievements.length), Array(8).fill(128));

  payload = matched([...trophies.slice(0, -1), { ...platinum, id: "NPWR12399_00:0" }]);
  assert.equal(await loadDeckyShadPs4NativeProjection(appId, viewer), undefined);
});

test("PS4 collections retain verified sets and show the latest earned trophy in both native layouts", async (context) => {
  const second = { ...platinum, id: "NPWR12346_00:0", setTitle: "Second game", unlocked: false };
  const third = { ...platinum, id: "NPWR12347_00:0", setTitle: "Third game", grade: "gold",
    title: "Latest challenge trophy", unlockedAt: Date.parse("2026-08-31T12:06:00Z") / 1_000 };
  setDeckyBackendCallImplementationForTests(async <T>() => matched([platinum, second, third]) as T);
  context.after(() => setDeckyBackendCallImplementationForTests(undefined));
  const projection = await loadDeckyShadPs4NativeProjection(appId, viewer);
  assert.ok(projection);
  assert.equal(projection.model.nTotal, 3);
  assert.equal(projection.model.nAchieved, 2);
  assert.equal(projection.queryBase.nTotal, 1);
  assert.deepEqual(projection.querySubsets.map(({ name, model }) => [name, model.nTotal, model.nAchieved]), [
    ["Second game", 1, 0],
    ["Third game", 1, 1],
  ]);
  const { exports: dates } = loadLocalComponent("src/platform/decky/decky-native-achievement-dates.tsx", {
    "./decky-native-achievement-actions": loadLocalComponent("src/platform/decky/decky-native-achievement-actions.tsx").exports,
    "./decky-settings": { useDeckySettings: () => ({ nativeSteamLanguage: "de" }) },
  });
  const { exports } = loadLocalComponent("src/platform/decky/decky-native-playstation-trophy-banner.tsx", {
    "./assets/achievement-badge/ps3.svg": "ps3.svg",
    "./assets/achievement-badge/ps3-controller.svg": "ps3-controller.svg",
    "./assets/achievement-badge/ps4.svg": "ps4.svg",
    "./assets/achievement-badge/ps4-controller.svg": "ps4-controller.svg",
    "./assets/achievement-badge/ps5.svg": "ps5.svg",
    "./assets/achievement-badge/ps5-controller.svg": "ps5-controller.svg",
    "./assets/unlocked-lock.svg": "unlocked-lock.svg",
    "./decky-native-achievement-dates": dates,
    "./decky-native-achievement-hero-sets": loadLocalComponent("src/platform/decky/decky-native-achievement-hero-sets.tsx").exports,
  });
  for (const surface of ["library", "overlay"]) {
    assert.match(renderToStaticMarkup(createElement(exports.PlayStationTrophyBanner, { platform: "ps4", projection, surface })),
      /data-ac-native-achievement-hero-anchor="ps4"/u);
  }
  const renderHero = (layout: string, title: string) => renderToStaticMarkup(
    createElement(exports.PlayStationHeroContent, { platform: "ps4", layout, projection,
      host: { title, artwork: "capsule.png", portrait: false } }));
  for (const layout of ["compact", "expanded"]) {
    const hero = renderHero(layout, projection.title + " [shadPS4]");
    assert.match(hero, /src="ps4\.svg" alt="PlayStation 4"/u);
    assert.match(hero, /<h1 class="ac-native-hero-title"[^>]*>A PS4 title<\/h1>/u);
    assert.doesNotMatch(hero, /\[shadPS4\]|Second game/u);
    assert.match(hero, /<progress[^>]*value="2" max="3"/u);
    assert.equal((hero.match(/<progress/gu) ?? []).length, 1);
    assert.match(hero, /alt="Platinum"[^>]*\/><span>1<\/span>/u);
    assert.match(hero, /alt="Gold"[^>]*\/><span>1<\/span>/u);
    assert.match(hero, /aria-expanded="false"/u);
    assert.match(hero, /Latest challenge trophy/u);
    assert.match(hero, /<time[^>]*class="ac-native-achievement-unlock-time"[^>]*dateTime="2026-08-31T12:06:00\.000Z"[^>]*>.*31\.08\.26,/u);
  }
  assert.match(renderHero("compact", "My shortcut [shadPS4]"), /My shortcut \[shadPS4\]/u);
});

test("PS4 badge opens Steam’s trophy route for the active shortcut and returns focus", async (context) => {
  setDeckyBackendCallImplementationForTests(async <T>() => matched([platinum, expansion]) as T);
  context.after(() => setDeckyBackendCallImplementationForTests(undefined));
  const projection = await loadDeckyShadPs4NativeProjection(appId, viewer);
  assert.ok(projection);

  const navigations: string[] = [];
  const focusTargets: unknown[] = [];
  const { exports } = loadLocalComponent("src/platform/decky/providers/shadps4/library.ts", {
    "@decky/ui": { Navigation: { Navigate: (route: string) => navigations.push(route) } },
    "../../decky-steam-gamepad-focus": { requestDeckySteamGamepadFocusAfterMount: (target: unknown) => focusTargets.push(target) },
    "./native-projection": { loadDeckyShadPs4NativeProjection: async () => projection },
  });
  assert.equal(exports.isDeckyShadPs4ShortcutCandidate({
    strShortcutExe: '"/home/deck/Applications/Shadps4-qt.AppImage"',
  }), true);
  assert.equal(exports.isDeckyShadPs4ShortcutCandidate({
    strShortcutExe: '"/home/deck/Applications/shadps4"', strShortcutLaunchOptions: "CUSA00123",
  }), true);
  assert.equal(exports.isDeckyShadPs4ShortcutCandidate({
    strShortcutExe: "/bin/bash", strShortcutLaunchOptions: '-c "/home/deck/Emulation/tools/launchers/shadps4.sh"',
  }), false);
  const badge = exports.resolveDeckyShadPs4LibraryBadgePresentation(projection);
  assert.equal(badge.provider, "shadps4");
  assert.equal(badge.statusLabel, "PLATINUM");
  assert.equal(badge.progress, 0.5, "DLC trophies still count toward total progress");

  let active = true;
  exports.loadDeckyShadPs4LibraryProjection({ appId, identity: "PS4 shortcut", viewer, isCurrent: () => active }, () => undefined);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(exports.openDeckyShadPs4LibraryTrophies(String(appId + 1)), undefined);
  const route = "/library/app/" + appId + "/achievements/my/individual";
  assert.equal(exports.openDeckyShadPs4LibraryTrophies(String(appId)), route);
  const badgeElement = {};
  exports.restoreDeckyShadPs4LibraryBadgeFocus(String(appId), badgeElement);
  assert.deepEqual(focusTargets, [badgeElement]);
  active = false;
  assert.equal(exports.openDeckyShadPs4LibraryTrophies(String(appId)), undefined);
  assert.deepEqual(navigations, [route]);
});

test("PS4 preserves the launch-once reason only for verified initialization failures", async (context) => {
  let response: unknown;
  setDeckyBackendCallImplementationForTests(async <T>() => response as T);
  context.after(() => setDeckyBackendCallImplementationForTests(undefined));
  const { exports } = loadLocalComponent("src/platform/decky/providers/shadps4/library.ts", {
    "@decky/ui": { Navigation: {} },
    "react": {
      createElement,
      useCallback: (callback: () => unknown) => callback,
      useSyncExternalStore: (_subscribe: unknown, read: () => unknown) => read(),
      useMemo: (resolve: () => unknown) => resolve(),
    },
    "./native-projection": { loadDeckyShadPs4NativeProjection },
    "../../decky-steam-gamepad-focus": {},
  });
  for (const reason of ["bad-media", "needs-initialization", "ready"]) {
    response = reason === "ready" ? matched([platinum]) : { status: "unavailable", reason };
    exports.loadDeckyShadPs4LibraryProjection({ appId, viewer, identity: reason, isCurrent: () => true },
      () => assert.equal(reason, "ready"));
    await new Promise(resolve => setImmediate(resolve));
    const badge = exports.useDeckyShadPs4LibraryBadge(String(appId));
    const status = renderToStaticMarkup(exports.renderShadPs4SetupNotice(appId));
    assert.equal(status.includes('role="status"'), reason === "needs-initialization");
    assert.equal(renderToStaticMarkup(exports.renderShadPs4SetupNotice(appId + 1)), "");
    assert.equal(badge.ready, reason === "ready");
    assert.equal(badge.setupNotice, reason === "needs-initialization" ? "Launch once in shadPS4 to initialize trophies." : undefined);
  }
});
