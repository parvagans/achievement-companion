import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { registerHooks } from "node:module";
import test from "node:test";
import { selectFullSetUnlock, selectTrophyCollectionCompletion } from "../src/platform/decky/providers/emulator-achievement-toast";
import { trackPcsx2Completion, type Pcsx2Unlock } from "../src/platform/decky/providers/pcsx2/achievement-completion";
import type { NativeRetroAchievementsProjection } from "../src/platform/decky/decky-native-retroachievements-projection";

const logoUrl = new URL("../src/platform/decky/assets/achievement-badge/xbox-360-medallion.svg", import.meta.url).href;
const ps2Mark = new URL("../src/platform/decky/assets/achievement-badge/ps2.svg", import.meta.url).href;
const logoHook = registerHooks({ load(url, context, next) {
  if (url === logoUrl || url === ps2Mark) return {
    format: "module", source: 'export default "console-logo"', shortCircuit: true,
  };
  return next(url, context);
} });
const { trackXeniaUnlocks } = await import("../src/platform/decky/providers/xenia/achievement-toast");
logoHook.deregister();

const start = 1_780_000_000_000;
const source = "a".repeat(64);
const locked = { id: 1, title: "Complete Act 1", gamerscore: 10, unlocked: false };
const earned = { ...locked, unlocked: true, unlockedAt: start / 1000 + 1 };

test("Xenia notices a fresh locked-to-unlocked transition once per running session", () => {
  const tracker = trackXeniaUnlocks(start, true);
  assert.deepEqual(tracker.observe({ source, achievements: [locked] }, start), []);
  tracker.unchanged(start + 1_000);
  assert.deepEqual(tracker.observe({ source, achievements: [earned] }, start + 1_200), [earned]);
  assert.deepEqual(tracker.observe({ source, achievements: [locked] }, start + 2_500), []);
  assert.deepEqual(tracker.observe({ source, achievements: [earned] }, start + 3_500), []);
});

test("Xenia never replays launch history, reload history, or another profile's unlocks", () => {
  const historical = { ...earned, unlockedAt: start / 1000 - 20 };
  const first = trackXeniaUnlocks(start, true);
  assert.deepEqual(first.observe({ source, achievements: [historical] }, start + 1_000), []);
  const reloaded = trackXeniaUnlocks(start, false);
  assert.deepEqual(reloaded.observe({ source, achievements: [earned] }, start + 2_000), []);
  assert.deepEqual(reloaded.observe({ source: "b".repeat(64), achievements: [{ ...earned, id: 3 }] }, start + 2_500), []);
});

test("Xenia reports an early unlock on a real launch and orders simultaneous notifications", () => {
  const tracker = trackXeniaUnlocks(start, true);
  const later = { ...earned, id: 2, gamerscore: 25, unlockedAt: start / 1000 + 2 };
  assert.deepEqual(tracker.observe({ source, achievements: [later, earned] }, start + 2_800), [earned, later]);
});

test("Xbox 360 completion requires every achievement, including hidden or zero-score rows", () => {
  const zeroScore = { ...locked, id: 2, gamerscore: 0 };
  const last = { ...zeroScore, unlocked: true };
  assert.equal(selectFullSetUnlock({ source, achievements: [earned, zeroScore] }, [earned]), undefined);
  assert.equal(selectFullSetUnlock({ source, achievements: [earned, last] }, []), undefined);
  assert.equal(selectFullSetUnlock({ source, achievements: [earned, last] }, [earned, last]), last);
});

test("PS2 completion requires a full verified RA set and respects the selected mode", () => {
  const game = { providerId: "retroachievements", gameId: "42", title: "PS2 fixture",
    status: "in_progress", summary: { unlockedCount: 1, totalCount: 3 }, metrics: [] } as const;
  const rows = ["1", "2", "3"].map(achievementId => ({
    providerId: game.providerId, gameId: game.gameId, achievementId, title: achievementId, metrics: [],
    isUnlocked: achievementId === "1", ...(achievementId === "1" ? { unlockMode: "hardcore" as const } : {}),
  }));
  const projection: NativeRetroAchievementsProjection = {
    status: "ready", appId: "2580000000", raGameId: game.gameId, title: game.title, mode: "both",
    achievements: rows, earned: 1, total: 3, detailSnapshot: { game, achievements: rows, reportedAchievementCount: 3 },
  };
  const unlock = (id: string, mode: Pcsx2Unlock["mode"] = "softcore", gameId = game.gameId as string): Pcsx2Unlock => ({
    id: `${gameId}:${id}:${mode}`, achievementId: id, gameId, title: id, mode, unlocked: true,
  });
  const complete = trackPcsx2Completion();
  const last = unlock("3");
  assert.equal(complete("profile", projection, [unlock("2"), unlock("3", "softcore", "99"), unlock("4")]), undefined);
  assert.equal(complete("profile", projection, [last]), last);
  assert.equal(complete("profile", projection, [last]), undefined);
  assert.equal(complete("another-profile", projection, [last]), undefined);
  assert.equal(complete("partial", { ...projection, detailSnapshot: { game, achievements: rows, reportedAchievementCount: 4 } }, [unlock("2"), last]), undefined);
  const hardcore = { ...projection, mode: "hardcore" } as const;
  assert.equal(complete("hardcore", hardcore, [unlock("2"), last]), undefined);
  const lastHardcore = unlock("3", "hardcore");
  assert.equal(complete("hardcore", hardcore, [unlock("2", "hardcore"), lastHardcore]), lastHardcore);
});

test("Platinum and 100% together need only one celebration", () => {
  const platinum = { ...earned, id: "NPWR01234_00:0", grade: "platinum" } as const;
  const bronze = { ...earned, id: "NPWR01234_00:1", grade: "bronze" } as const;
  assert.equal(selectTrophyCollectionCompletion({ source, achievements: [platinum, bronze] }, [bronze, platinum]), undefined);
  assert.equal(selectTrophyCollectionCompletion({ source, achievements: [platinum, bronze] }, [bronze]), bronze);
});

test("An undated unlock needs a recent locked baseline and stale unlocks are ignored after sleep", () => {
  const tracker = trackXeniaUnlocks(start, true);
  const undated = { ...locked, unlocked: true };
  const unseen = { ...undated, id: 3 };
  assert.deepEqual(tracker.observe({ source, achievements: [locked] }, start + 1_000), []);
  assert.deepEqual(tracker.observe({ source, achievements: [undated, unseen] }, start + 2_000), [undated]);
  assert.deepEqual(tracker.observe({ source, achievements: [{ ...earned, id: 4 }] }, start + 120_000), []);
});

test("the Decky notifier queues fresh unlocks and dismisses its active toast on exit", () => {
  const script = `
    import assert from "node:assert/strict";
    import { mock } from "node:test";
    import { registerHooks } from "node:module";
    import { renderToStaticMarkup } from "react-dom/server";
    import { setDeckyBackendCallImplementationForTests } from "./src/platform/decky/decky-backend-bridge.ts";

    const calls = [];
    let dismissed = 0;
    registerHooks({ load(url, context, next) {
      if (url.endsWith("/achievement-badge/ps2.svg")) {
        return { format: "module", source: 'export default "ps2-mark.svg"', shortCircuit: true };
      }
      return url.endsWith("/xbox-360-medallion.svg")
        ? { format: "module", source: 'export default "xbox-360-medallion.svg"', shortCircuit: true } : next(url, context);
    } });
    mock.module("@decky/api", { exports: { toaster: { toast(data) {
      calls.push(data);
      return { data, dismiss() { dismissed++; } };
    } } } });
    const { startXeniaAchievementToasts } = await import("./src/platform/decky/providers/xenia/achievement-toast.tsx");
    const now = 1780000000000;
    mock.timers.enable({ apis: ["setTimeout", "Date"], now });
    const one = { id: 1, title: "Complete Act 1", gamerscore: 10, unlocked: false };
    const two = { id: 2, title: "Second achievement", gamerscore: 25, unlocked: false };
    let rows = [one, two];
    setDeckyBackendCallImplementationForTests(async route => route === "get_xenia_achievement_toast_progress"
      ? { status: "ready", source: "a".repeat(64), achievements: rows }
      : route === "get_xenia_unlock_chime" ? "data:audio/mpeg;base64,SUQz" : true);
    const nextTask = () => new Promise(resolve => setImmediate(resolve));
    const stop = startXeniaAchievementToasts(2580000000, () => "76561198000000000", true);
    try {
      await nextTask();
      assert.equal(calls.length, 0);
      rows = rows.map(row => ({ ...row, unlocked: true, unlockedAt: now / 1000 + 1 }));
      mock.timers.tick(1250);
      await nextTask();
      await nextTask();
      assert.equal(calls.length, 1);
      const markup = renderToStaticMarkup(calls[0].title);
      assert.match(markup, /Achievement unlocked/);
      assert.match(markup, /@keyframes ac-xenia-unlock-capsule/);
      assert.match(markup, /@keyframes ac-xenia-unlock-orb/);
      assert.match(markup, /prefers-reduced-motion: reduce/);
      assert.match(renderToStaticMarkup(calls[0].body), /10G.*Complete Act 1/);
      assert.equal(calls[0].playSound, false);
      assert.equal(calls[0].sound, 0);
      assert.equal(calls[0].eType, 14);
      assert.doesNotMatch(renderToStaticMarkup(calls[0].logo), />AC</);
      assert.equal(calls[0].onClick, undefined);
      assert.equal(calls[0].className, "ac-xenia-unlock-toast");
      mock.timers.tick(4400);
      await nextTask();
      assert.equal(calls.length, 2);
      assert.match(renderToStaticMarkup(calls[1].title), /Completed · 100%/);
      assert.equal(calls[1].className, "ac-xenia-unlock-toast ac-emulator-completion-toast");
      assert.match(renderToStaticMarkup(calls[1].body), /25G.*Second achievement/);
      stop();
      assert.equal(dismissed, 1);
      mock.timers.tick(20000);
      await nextTask();
      assert.equal(calls.length, 2);
    } finally { stop(); mock.timers.reset(); }

    const { startRpcs3TrophyToasts } = await import("./src/platform/decky/providers/rpcs3/trophy-toast.tsx");
    const session = new Map();
    Object.defineProperty(globalThis, "sessionStorage", {
      value: { getItem: key => session.get(key) ?? null, setItem: (key, value) => session.set(key, value) },
    });
    const secret = { id: "NPWR01234_00:1", title: "Hidden Trophy", unlocked: false, grade: "silver" };
    const iconUrl = "data:image/png;base64,AAAA";
    for (const mode of ["ac", "steam"]) {
      mock.timers.enable({ apis: ["setTimeout", "Date"], now });
      calls.length = 0;
      const revisions = [];
      let achievements = [secret];
      setDeckyBackendCallImplementationForTests(async (route, payload) => {
        if (route !== "get_rpcs3_achievement_toast_progress") return undefined;
        revisions.push(payload.revision);
        return { status: "ready", source: "a".repeat(64), revision: "b".repeat(64), achievements };
      });
      const stop = startRpcs3TrophyToasts(2580000001, () => "76561198000000000", false, mode, false);
      try {
        await nextTask();
        assert.equal(calls.length, 0);
        achievements = [{ ...secret, title: "A Real Trophy", unlocked: true, unlockedAt: now / 1000 + 1, iconUrl },
          { ...secret, id: "NPWR01234_00:2", unlocked: false }];
        mock.timers.tick(1250);
        await nextTask();
        assert.deepEqual(revisions, ["", "b".repeat(64)]);
        assert.equal(calls.length, 1);
        const [toast] = calls;
        // Replaying the same unlock after changing toast mode should not re-award a milestone.
        assert.match(renderToStaticMarkup(toast.title), /You have earned a trophy/);
        mock.timers.tick(4399);
        await nextTask();
        assert.equal(calls.length, 1);
        mock.timers.tick(1);
        await nextTask();
        assert.equal(calls.length, mode === "ac" ? 2 : 1);
        if (mode === "ac") assert.match(renderToStaticMarkup(calls[1].title), /First trophy/);
        assert.match(renderToStaticMarkup(toast.body), /A Real Trophy/);
        assert.match(renderToStaticMarkup(toast.logo), /data:image/);
        assert.equal(toast.playSound, mode === "steam");
        assert.equal(toast.className, mode === "ac" ? "ac-rpcs3-trophy-toast" : undefined);
        assert.equal(toast.onClick, undefined);
        if (mode === "ac") assert.match(renderToStaticMarkup(toast.body), /alt="Silver"/);
      } finally { stop(); mock.timers.reset(); }
    }

    const { readDeckySettings, saveDeckySettings } = await import("./src/platform/decky/decky-settings.ts");
    const store = new Map();
    Object.defineProperty(globalThis, "localStorage", {
      value: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) },
    });
    const preferences = { ...readDeckySettings(), emulatorToastMode: "ac", emulatorToastByConsole: {
      xenia: { size: "large", position: "bottom-center", sound: "silent" },
      rpcs3: { size: "small", position: "top-right", sound: "chime" },
      shadps4: { size: "medium", position: "default", sound: "silent" },
      pcsx2: { size: "medium", position: "default", sound: "chime" },
    } };
    assert.equal(await saveDeckySettings(preferences), true);
    setDeckyBackendCallImplementationForTests(async route => assert.fail("Unexpected preview backend call: " + route));
    const { previewRpcs3TrophyToast } = await import("./src/platform/decky/providers/rpcs3/trophy-toast.tsx");
    const { previewXeniaAchievementToast } = await import("./src/platform/decky/providers/xenia/achievement-toast.tsx");
    calls.length = 0;
    await previewXeniaAchievementToast();
    await previewRpcs3TrophyToast();
    assert.deepEqual(readDeckySettings(), preferences);
    assert.deepEqual(calls.map(toast => toast.className), ["ac-xenia-unlock-toast", "ac-rpcs3-trophy-toast"]);
    for (const toast of calls) {
      assert.match(renderToStaticMarkup(toast.title), toast === calls[0] ? /Toast preview/ : /Rare trophy earned! · 6\.4%/);
      assert.equal(toast.playSound, false);
      assert.equal(toast.showNewIndicator, false);
      assert.equal(toast.onClick, undefined);
    }
    assert.equal(calls[0].title.props.layout.scale, 1.18);
    assert.match(calls[0].title.props.layout.rules, /left: 50%/);
    assert.match(calls[0].title.props.layout.rules, /bottom: 28px/);
    assert.equal(calls[1].title.props.layout.scale, .82);
    assert.match(calls[1].title.props.layout.rules, /right: 5vw/);
    assert.match(calls[1].title.props.layout.rules, /top: 16px/);
    assert.match(renderToStaticMarkup(calls[0].body), /20G.*Sample achievement/);
    assert.match(renderToStaticMarkup(calls[1].body), /Silver.*Sample trophy/);
    const { previewSteamAchievementToast } = await import("./src/platform/decky/providers/emulator-toast-presentation.tsx");
    await previewSteamAchievementToast();
    assert.deepEqual(readDeckySettings(), preferences);
    assert.equal(calls[2].title, "Toast preview");
    assert.equal(calls[2].body, "Sample achievement");
    assert.equal(calls[2].className, undefined);
    assert.equal(calls[2].playSound, true);

    const { previewShadPs4TrophyToast, startShadPs4TrophyToasts } = await import("./src/platform/decky/providers/shadps4/trophy-toast.tsx");
    await previewShadPs4TrophyToast();
    assert.match(renderToStaticMarkup(calls[3].title), /Sample trophy/);
    assert.match(renderToStaticMarkup(calls[3].title), /@keyframes ac-shadps4-trophy-in/);
    assert.match(renderToStaticMarkup(calls[3].title), /prefers-reduced-motion: reduce/);
    assert.match(renderToStaticMarkup(calls[3].body), /Rare trophy earned! · 6\.4%/);
    assert.equal(calls[3].className, "ac-shadps4-trophy-toast");
    const { showEmulatorConsoleToast } = await import("./src/platform/decky/providers/emulator-toast-styles.tsx");
    const platinum = await showEmulatorConsoleToast("shadps4", { title: "Final Trophy", grade: "platinum" }, () => true, "ac");
    assert.match(renderToStaticMarkup(platinum.data.body), /Platinum earned/);
    assert.equal(platinum.data.className, "ac-shadps4-trophy-toast ac-emulator-completion-toast");
    calls.pop();
    assert.equal(calls[3].playSound, false);
    assert.match(calls[3].title.props.layout.rules, /left: -20px/);
    assert.match(calls[3].title.props.layout.rules, /top: 16px/);
    assert.equal(await saveDeckySettings({ ...preferences, emulatorToastByConsole: {
      ...preferences.emulatorToastByConsole,
      shadps4: { ...preferences.emulatorToastByConsole.shadps4, sound: "custom" },
    } }), true);
    for (const mode of ["ac", "steam"]) {
      mock.timers.enable({ apis: ["setTimeout", "Date"], now });
      calls.length = 0;
      const revisions = [];
      const soundRequests = [];
      let achievements = [
        { id: "NPWR01234_00:1", title: "Hidden Trophy", unlocked: false, grade: "silver" },
        { id: "NPWR01234_00:2", title: "Another Trophy", unlocked: false, grade: "gold" },
      ];
      setDeckyBackendCallImplementationForTests(async (route, payload) => {
        if (route === "get_emulator_toast_sound") {
          soundRequests.push(payload);
          return "data:audio/wav;base64,UklGRg==";
        }
        assert.equal(route, "get_shadps4_achievement_toast_progress");
        revisions.push(payload.revision);
        return { status: "ready", source: "a".repeat(64), revision: "b".repeat(64), achievements };
      });
      const stop = startShadPs4TrophyToasts(2580000002, () => "76561198000000000", false, mode);
      try {
        await nextTask();
        assert.equal(calls.length, 0);
        achievements = [{ ...achievements[0], title: "A Real PS4 Trophy", unlocked: true, unlockedAt: now / 1000 + 1 }, achievements[1]];
        mock.timers.tick(1250);
        await nextTask();
        assert.deepEqual(revisions, ["", "b".repeat(64)]);
        assert.deepEqual(soundRequests, mode === "ac" ? ["shadps4"] : []);
        assert.equal(calls.length, 1);
        const [toast] = calls;
        assert.match(renderToStaticMarkup(mode === "ac" ? toast.title : toast.body), /A Real PS4 Trophy/);
        assert.equal(toast.playSound, mode === "steam");
        assert.equal(toast.className, mode === "ac" ? "ac-shadps4-trophy-toast" : undefined);
      } finally { stop(); mock.timers.reset(); }
    }
    const swapped = { ...preferences, emulatorToastByConsole: {
      ...preferences.emulatorToastByConsole,
      shadps4: { style: "xenia", sound: "custom", size: "small", position: "top-right" },
      xenia: { ...preferences.emulatorToastByConsole.xenia, style: "shadps4" },
    } };
    assert.equal(await saveDeckySettings(swapped), true);
    const audioRequests = [];
    setDeckyBackendCallImplementationForTests(async (route, ...args) => {
      audioRequests.push([route, ...args]);
      return "data:audio/wav;base64,UklGRg==";
    });
    calls.length = 0;
    await previewShadPs4TrophyToast();
    await previewXeniaAchievementToast();
    assert.deepEqual(audioRequests, [["get_emulator_toast_sound", "shadps4"]]);
    assert.deepEqual(calls.map(toast => toast.className), ["ac-xenia-unlock-toast", "ac-shadps4-trophy-toast"]);
    assert.match(renderToStaticMarkup(calls[0].body), /Silver.*Sample trophy/);
    assert.doesNotMatch(renderToStaticMarkup(calls[0].body), /\d+G/);
    assert.match(renderToStaticMarkup(calls[1].body), /20G/);
    assert.equal(calls[0].title.props.layout.scale, .82);
    assert.match(calls[0].title.props.layout.rules, /right: 16px/);
    assert.equal(calls[0].playSound, false);
    assert.equal(await saveDeckySettings(preferences), true);

    const { previewPcsx2AchievementToast, startPcsx2AchievementToasts } = await import("./src/platform/decky/providers/pcsx2/achievement-toast.tsx");
    calls.length = 0;
    await previewPcsx2AchievementToast();
    assert.equal(calls[0].className, "ac-pcsx2-achievement-toast");
    assert.match(renderToStaticMarkup(calls[0].body), /Toast preview.*10 pts.*Hardcore/);
    assert.match(renderToStaticMarkup(calls[0].logo), /ps2-mark\.svg/);
    for (const mode of ["ac", "steam"]) {
      mock.timers.enable({ apis: ["setTimeout", "Date"], now });
      calls.length = 0;
      const earned = { id: "10:12:softcore", gameId: "10", achievementId: "12", mode: "softcore",
        title: "From log", unlocked: true, unlockedAt: now / 1000 + 1 };
      const game = { raGameId: "10", achievements: [{ achievementId: "12", title: "From RA", points: 15,
        badgeImageUrl: "https://i.retroachievements.org/Badge/12345.png" }] };
      let achievements = [];
      setDeckyBackendCallImplementationForTests(async route => {
        assert.equal(route, "get_pcsx2_achievement_toast_progress");
        return { status: "ready", source: "a".repeat(64), achievements };
      });
      const stop = startPcsx2AchievementToasts(2580000003, () => "76561198000000000", true, mode, () => game);
      try {
        await nextTask();
        achievements = [{ ...earned, id: "20:12:softcore", gameId: "20" }, earned];
        mock.timers.tick(1250);
        await nextTask();
        assert.equal(calls.length, 1);
        const [toast] = calls;
        assert.match(renderToStaticMarkup(mode === "ac" ? toast.title : toast.body), /From RA/);
        assert.match(renderToStaticMarkup(toast.logo), /12345\.png/);
        if (mode === "ac") assert.match(renderToStaticMarkup(toast.body), /15 pts.*Softcore/);
        assert.equal(toast.playSound, mode === "steam");
        assert.equal(toast.className, mode === "ac" ? "ac-pcsx2-achievement-toast" : undefined);
      } finally { stop(); mock.timers.reset(); }
    }
  `;
  const result = spawnSync(process.execPath, ["--experimental-test-module-mocks", "--import", "tsx", "--input-type=module"], {
    cwd: process.cwd(), input: script, encoding: "utf8", timeout: 15_000,
  });
  assert.equal(result.status, 0, [result.stdout, result.stderr].filter(Boolean).join("\n"));
});
