import assert from "node:assert/strict";
import test from "node:test";
import { observeSteamBadgeProgress } from "../src/platform/decky/ac-steam-badge-progress";

const cuphead = 268910;
const snapshot = (earned: number) => ({
  result: 1,
  data: { rgAchievements: Array.from({ length: 42 }, (_, index) => ({ bAchieved: index < earned })) },
});

type Runtime = Parameters<typeof observeSteamBadgeProgress>[0];
type Sessions = NonNullable<NonNullable<Runtime["SteamClient"]>["GameSessions"]>;

test("Steam game-page progress follows unlocks and game exit without a Web API refresh", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let activeViewer = true;
  let overviewEarned = 5;
  let owned = 5;
  let reads = 0;
  let removed = 0;
  let overviewChanged: (() => void) | undefined;
  let unlock: Parameters<NonNullable<Sessions["RegisterForAchievementNotification"]>>[0] | undefined;
  let lifetime: Parameters<NonNullable<Sessions["RegisterForAppLifetimeNotifications"]>>[0] | undefined;
  const subscription = () => ({ unregister: () => { removed++; } });
  const result: { earned: number; total: number }[] = [];
  const runtime: Runtime = {
    appStore: { GetAppOverviewByAppID: appid => ({ appid, app_type: 1 }) },
    appDetailsStore: {
      GetAchievements: () => ({ nAchieved: overviewEarned, nTotal: 42 }),
      RegisterForAppData: (_, listener) => { overviewChanged = listener; return subscription(); },
    },
    SteamClient: {
      Apps: { GetMyAchievementsForApp: async () => { reads++; return snapshot(owned); } },
      GameSessions: {
        RegisterForAchievementNotification: listener => { unlock = listener; return subscription(); },
        RegisterForAppLifetimeNotifications: listener => { lifetime = listener; return subscription(); },
      },
    },
  };
  const dispose = observeSteamBadgeProgress(runtime, cuphead, () => activeViewer, counts => result.push(counts));
  await Promise.resolve();
  assert.deepEqual(result, [{ earned: 5, total: 42 }]);
  assert.equal(reads, 1);

  owned = 7;
  unlock?.({ unAppID: 620, achievement: { bAchieved: true } });
  t.mock.timers.tick(180);
  assert.equal(reads, 1);
  unlock?.({ unAppID: cuphead, achievement: { bAchieved: true } });
  unlock?.({ unAppID: cuphead, achievement: { bAchieved: true } });
  t.mock.timers.tick(180);
  await Promise.resolve();
  assert.deepEqual(result.at(-1), { earned: 7, total: 42 });
  assert.equal(reads, 2, "two unlock notifications cause one local snapshot read");
  overviewEarned = 6;
  overviewChanged?.();
  assert.deepEqual(result.at(-1), { earned: 7, total: 42 });
  t.mock.timers.tick(180);
  await Promise.resolve();
  assert.deepEqual(result.at(-1), { earned: 7, total: 42 });

  owned = 8;
  lifetime?.({ unAppID: cuphead, bRunning: false });
  t.mock.timers.tick(180);
  await Promise.resolve();
  assert.deepEqual(result.at(-1), { earned: 8, total: 42 });

  owned = 9;
  lifetime?.({ unAppID: cuphead, bRunning: false });
  t.mock.timers.tick(180);
  activeViewer = false;
  await Promise.resolve();
  assert.deepEqual(result.at(-1), { earned: 8, total: 42 });
  dispose();
  assert.equal(removed, 3);

  activeViewer = true;
  const before = reads;
  observeSteamBadgeProgress(runtime, 0x80000001, () => true, () => assert.fail("non-Steam shortcut published"));
  assert.equal(reads, before);
});
