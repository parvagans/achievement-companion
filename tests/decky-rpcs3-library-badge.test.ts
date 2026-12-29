import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { setDeckyBackendCallImplementationForTests } from "../src/platform/decky/decky-backend-bridge";
import { resolveDeckyRpcs3LibraryBadgePresentation } from "../src/platform/decky/providers/rpcs3/library-badge-presentation";
import {
  clearDeckyRpcs3LibraryProjection,
  loadDeckyRpcs3LibraryProjection,
  readDeckyRpcs3LibraryProjection,
  readDeckyRpcs3LibraryStatus,
} from "../src/platform/decky/providers/rpcs3/library-projection";
import { loadLocalComponent } from "./helpers/render-decky-component";

function trophies(nAchieved: number, nTotal: number, platinumEarned = false) {
  return { title: "Example PS3 Game", model: { nAchieved, nTotal }, platinumEarned };
}

test("RPCS3 badge distinguishes active progress, completion, and Platinum with unfinished DLC", () => {
  assert.deepEqual(resolveDeckyRpcs3LibraryBadgePresentation(trophies(4, 5)), {
    ariaLabel: "Open local RPCS3 trophies for Example PS3 Game, 4 of 5 earned, 1 left",
    provider: "rpcs3",
    variant: "in-progress",
    statusLabel: "1 LEFT",
    almost: true,
    countLabel: "4 / 5",
    progress: 0.8,
  });
  const active = resolveDeckyRpcs3LibraryBadgePresentation(trophies(0, 5));
  assert.equal(active?.statusLabel, "IN PROGRESS");
  assert.equal(active?.countLabel, "0 / 5");
  assert.equal(active?.progress, 0);
  const completed = resolveDeckyRpcs3LibraryBadgePresentation(trophies(5, 5));
  assert.equal(completed?.statusLabel, "COMPLETE");
  assert.equal(completed?.progress, 1);
  assert.match(completed?.ariaLabel ?? "", /all trophies earned/u);
  const platinum = resolveDeckyRpcs3LibraryBadgePresentation(trophies(4, 5, true));
  assert.equal(platinum?.statusLabel, "PLATINUM");
  assert.equal(platinum?.countLabel, "4 / 5");
  assert.equal(platinum?.progress, 0.8);
  assert.match(platinum?.ariaLabel ?? "", /Platinum earned/u);
  assert.equal(resolveDeckyRpcs3LibraryBadgePresentation(trophies(0, 0)), undefined);
  assert.equal(resolveDeckyRpcs3LibraryBadgePresentation(trophies(6, 5)), undefined);
});

test("Dial and Bar render console logos and distinguish platinum from a full set", () => {
  const { exports } = loadLocalComponent("src/platform/decky/decky-game-page-achievement-badge-theme.tsx", {
    "./assets/steam.svg": "steam.svg",
    "./assets/info.svg": "info.svg",
    "./assets/achievement-badge/playstation.svg": "playstation.svg",
    "./assets/achievement-badge/ps3.svg": "ps3.svg",
    "./assets/achievement-badge/ps4.svg": "ps4.svg",
    "./assets/achievement-badge/ps5.svg": "ps5.svg",
    "./assets/achievement-badge/gog.svg": "gog.svg",
    "./assets/achievement-badge/xbox-360.svg": "xbox-360.svg",
    "./providers/xbox-network/symbol": { XBOX_NETWORK_SYMBOL_URL: "xbox-network.svg" },
    "./decky-game-status-icon": { DeckyGameStatusIcon: () => null },
    "./providers/retroachievements/icon": { RETROACHIEVEMENTS_PROVIDER_ICON_SRC: "ra.png" },
  });

  const render = (earned: number, platinumEarned = false, badgeStyle = "dial") => renderToStaticMarkup(createElement(exports.DeckyGamePageAchievementBadgeVisual, {
    presentation: resolveDeckyRpcs3LibraryBadgePresentation(trophies(earned, 5, platinumEarned)),
    size: "small", badgeStyle,
  }));
  const visible = (markup: string) => markup.replace(/<[^>]+>/gu, "");
  assert.match(render(4), /stroke-dasharray="80 20"/u);
  const bar = render(4, false, "bar");
  assert.match(bar, /width:80%/u);
  assert.doesNotMatch(bar, /stroke-dasharray/u);
  assert.match(bar, /data-ac-qam-design-icon="target"/u);
  assert.match(visible(bar), /1 LEFT.*4 \/ 5/u);
  assert.match(render(4), /src="ps3.svg"/u);
  assert.equal(exports.resolveDeckyGamePageAchievementBadgeProviderIconUrl("shadps4", "perfected"), "ps4.svg");
  assert.equal(exports.resolveDeckyGamePageAchievementBadgeProviderIconUrl("ps3", "in-progress"), "ps3.svg");
  assert.equal(exports.resolveDeckyGamePageAchievementBadgeProviderIconUrl("ps4", "in-progress"), "ps4.svg");
  assert.equal(exports.resolveDeckyGamePageAchievementBadgeProviderIconUrl("psn", "in-progress"), "playstation.svg");
  assert.equal(exports.resolveDeckyGamePageAchievementBadgeProviderIconUrl("ps5", "in-progress"), "ps5.svg");
  assert.equal(exports.resolveDeckyGamePageAchievementBadgeProviderIconUrl("xenia", "in-progress"), "xbox-360.svg");
  assert.equal(exports.resolveDeckyGamePageAchievementBadgeProviderIconUrl("xbox-network", "in-progress"), "xbox-network.svg");
  assert.equal(exports.resolveDeckyGamePageAchievementBadgeProviderIconUrl("gog", "in-progress"), "gog.svg");
  assert.equal(exports.resolveDeckyGamePageAchievementBadgeProviderIconUrl("xenia", "loading"), "info.svg");
  assert.match(visible(render(4)), /1 LEFT.*4 \/ 5/u);
  const platinum = render(4, true);
  assert.match(visible(platinum), /PLATINUM.*4 \/ 5/u);
  assert.doesNotMatch(render(4), /data-ac-game-page-badge-status-icon/u);
  const complete = render(5);
  assert.match(visible(complete), /COMPLETE.*5 \/ 5/u);
  assert.match(complete, /data-ac-game-page-badge-status-icon="crown-laurel"/u);
});

test("Minimal RPCS3 badge uses the shared compact shell and identifies the local provider separately", () => {
  const { exports } = loadLocalComponent("src/platform/decky/decky-game-page-achievement-badge-minimal.tsx", {
    "./assets/achievement-badge/crown-laurel.svg": "crown.svg",
    "./assets/flag.svg": "flag.svg",
    "./decky-game-page-achievement-badge-theme": {
      resolveDeckyGamePageAchievementBadgeProviderIconUrl: (provider: string, variant: string) => {
        assert.equal(provider, "rpcs3");
        assert.equal(variant, "in-progress");
        return "ps3.svg";
      },
    },
  });
  const markup = renderToStaticMarkup(createElement(exports.DeckyGamePageAchievementBadgeMinimal, {
    focused: false,
    presentation: resolveDeckyRpcs3LibraryBadgePresentation(trophies(4, 5)),
    size: "small",
  }));
  assert.match(markup, /data-ac-game-page-badge-style="minimal"/u);
  assert.match(markup, /data-ac-game-page-badge-provider-icon="rpcs3" src="ps3.svg" width="32" height="18"/u);
  assert.match(markup, /min-width:188px;width:max-content;height:44px/u);
  assert.match(markup, /data-ac-qam-design-icon="target"/u);
  assert.match(markup, /1 LEFT.*>4\/5</u);
});

test("RPCS3 badge opens only a verified native trophy page and restores focus once to the matching shortcut", () => {
  const routes: string[] = [];
  const focused: object[] = [];
  let verified = true;
  const { exports } = loadLocalComponent("src/platform/decky/providers/rpcs3/library-badge.ts", {
    "@decky/ui": { Navigation: { Navigate: (route: string) => { routes.push(route); } } },
    "./library-projection": { readDeckyRpcs3LibraryProjection: (appId: number) => verified && appId === 3000000123 ? trophies(4, 5) : undefined },
    "../../decky-steam-gamepad-focus": { requestDeckySteamGamepadFocusAfterMount: (element: object) => { focused.push(element); } },
  });
  assert.equal(exports.openDeckyRpcs3LibraryTrophies("100"), undefined);
  assert.equal(exports.openDeckyRpcs3LibraryTrophies("3000000123"), "/library/app/3000000123/achievements/my/individual");
  const badge = {};
  exports.restoreDeckyRpcs3LibraryBadgeFocus("3000000123", null);
  exports.restoreDeckyRpcs3LibraryBadgeFocus("3000000123", badge);
  exports.restoreDeckyRpcs3LibraryBadgeFocus("3000000123", badge);
  assert.deepEqual(focused, [badge]);

  exports.openDeckyRpcs3LibraryTrophies("3000000123");
  exports.restoreDeckyRpcs3LibraryBadgeFocus("3000000124", {});
  exports.restoreDeckyRpcs3LibraryBadgeFocus("3000000123", badge);
  assert.deepEqual(focused, [badge], "a different library game must not inherit the previous focus request");
  verified = false;
  assert.equal(exports.openDeckyRpcs3LibraryTrophies("3000000123"), undefined);
  assert.deepEqual(routes, [
    "/library/app/3000000123/achievements/my/individual",
    "/library/app/3000000123/achievements/my/individual",
  ]);
});
test("RPCS3 surfaces only scoped trophy notices and publishes no achievements while waiting for usable data", async (context) => {
  let response: unknown;
  setDeckyBackendCallImplementationForTests(async <T>(): Promise<T> => response as T);
  context.after(() => {
    setDeckyBackendCallImplementationForTests(undefined);
    clearDeckyRpcs3LibraryProjection();
  });
  const { exports } = loadLocalComponent("src/platform/decky/providers/rpcs3/library-badge.ts", {
    "@decky/ui": { Navigation: { Navigate: () => assert.fail("An unresolved notice must not navigate") } },
    react: {
      useCallback: (callback: () => unknown) => callback,
      useMemo: (factory: () => unknown) => factory(),
      useSyncExternalStore: (_subscribe: () => unknown, read: () => unknown) => read(),
    },
    "./library-projection": { readDeckyRpcs3LibraryProjection, readDeckyRpcs3LibraryStatus },
    "../../decky-steam-gamepad-focus": {},
  });
  const scope = { appId: 3_000_000_123, identity: "example PS3 ISO", viewer: "76561198000000000", isCurrent: () => true };
  const fixtures = [
    ["needs-initialization", "Launch once in RPCS3 to initialize trophies."],
    ["needs-collection-initialization", "Launch each game in RPCS3 once to initialize its trophies."],
    ["ambiguous-trophy-set", "Several RPCS3 trophy sets were found for this game."],
    ["iso-metadata-unavailable", "RPCS3 trophy metadata could not be read from this ISO."],
    ["trophy-progress-incomplete", "RPCS3 trophy progress is incomplete. 2 earned · 3 unknown."],
    ["ignored backend text", undefined],
  ] as const;
  for (const [reason, notice] of fixtures) {
    clearDeckyRpcs3LibraryProjection();
    response = { status: "unavailable", reason, progress: { verifiedEarned: 2, verifiedTotal: 2, total: 5 } };
    loadDeckyRpcs3LibraryProjection(scope, () => assert.fail("An unresolved notice must not publish trophies"));
    await new Promise<void>((resolve) => setImmediate(resolve));
    const badge = exports.useDeckyRpcs3LibraryBadge(String(scope.appId));
    const setup = reason === "needs-initialization" || reason === "needs-collection-initialization";
    const abovePlay = renderToStaticMarkup(exports.renderRpcs3SetupNotice(scope.appId));
    assert.equal(badge.notice, setup ? undefined : notice);
    assert.equal(badge.setupNotice, setup ? notice : undefined);
    assert.equal(abovePlay.includes('role="status"'), setup);
    if (setup) assert.ok(abovePlay.includes(notice!));
    else assert.equal(abovePlay, "");
    assert.equal(renderToStaticMarkup(exports.renderRpcs3SetupNotice(scope.appId + 1)), "");
    assert.equal(badge.presentation, undefined);
    assert.equal(badge.ready, false);
    assert.equal(exports.openDeckyRpcs3LibraryTrophies(String(scope.appId)), undefined);
    assert.equal(exports.useDeckyRpcs3LibraryBadge(String(scope.appId + 1)), undefined);
  }
});

test("an open RPCS3 card retries missing initialization and cancels when the page is replaced", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0;
  let response: unknown = { status: "unavailable", reason: "needs-initialization" };
  setDeckyBackendCallImplementationForTests(async <T>(): Promise<T> => {
    calls += 1;
    return response as T;
  });
  context.after(() => {
    clearDeckyRpcs3LibraryProjection();
    setDeckyBackendCallImplementationForTests(undefined);
  });
  const flush = () => new Promise<void>(resolve => setImmediate(resolve));
  const scope = { appId: 3_000_000_123, identity: "PS3 disc", viewer: "76561198000000000", isCurrent: () => true };
  const ready = context.mock.fn();
  loadDeckyRpcs3LibraryProjection(scope, ready);
  await flush();
  assert.equal(readDeckyRpcs3LibraryStatus(scope.appId), "needs-initialization");
  assert.equal(calls, 1);
  context.mock.timers.tick(9_999);
  assert.equal(calls, 1);
  response = { status: "ready", setId: "NPWR12345_00", title: "PS3 game", trophies: [
    { id: 0, title: "First trophy", description: "", grade: "bronze", hidden: false, unlocked: true },
  ] };
  context.mock.timers.tick(1);
  await flush();
  assert.equal(calls, 2);
  assert.equal(ready.mock.callCount(), 1);
  assert.equal(readDeckyRpcs3LibraryProjection(scope.appId)?.model.nAchieved, 1);
  context.mock.timers.tick(120_000);
  assert.equal(calls, 2);

  response = { status: "unavailable", reason: "needs-collection-initialization" };
  loadDeckyRpcs3LibraryProjection({ ...scope, identity: "changed shortcut" }, ready);
  await flush();
  assert.equal(calls, 3);
  clearDeckyRpcs3LibraryProjection();
  context.mock.timers.tick(120_000);
  assert.equal(calls, 3);
});
