import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";

const weekMs = 7 * 24 * 60 * 60 * 1000;
const weekEpoch = Date.UTC(1970, 0, 5);
const maxDate = 8.64e15;
const goalBounds = [
  ["unlocks", 5, 7], ["days", 2, 3], ["bestDay", 3, 4], ["sprint", 2, 2], ["providers", 2, 2],
] as const;
const invalidResponse = "Invalid AC weekly response";

type GoalBounds = typeof goalBounds[number];
type GoalKind = GoalBounds[0];

export type WeeklyGoal = { target: number; progress: number } & (
  { kind: Exclude<GoalKind, "sprint"> } | { kind: "sprint"; minutes: number }
);
export type WeeklyWeek = { start: number; goals: WeeklyGoal[] };
export type WeeklyBoard = { now: number; weeks: [WeeklyWeek, WeeklyWeek] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function hasKeys(value: object, keys: string[]) {
  const actual = Object.keys(value);
  return actual.length === keys.length && keys.every(key => actual.includes(key));
}

function integerBetween(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

function parseGoal(value: unknown, [kind, min, max]: GoalBounds): WeeklyGoal {
  const keys = kind === "sprint" ? ["kind", "target", "progress", "minutes"] : ["kind", "target", "progress"];
  if (!isRecord(value) || !hasKeys(value, keys)) throw new Error(invalidResponse);
  const { kind: suppliedKind, target, progress, minutes } = value;
  if (suppliedKind !== kind || !integerBetween(target, min, max) || !integerBetween(progress, 0, target)) {
    throw new Error(invalidResponse);
  }
  if (kind !== "sprint") return { kind, target, progress };
  if (minutes !== 30 && minutes !== 45 && minutes !== 60) throw new Error(invalidResponse);
  return { kind, target, progress, minutes };
}

function parseWeek(value: unknown, start: number): WeeklyWeek {
  if (!isRecord(value) || !hasKeys(value, ["start", "goals"])) throw new Error(invalidResponse);
  const { start: suppliedStart, goals } = value;
  if (suppliedStart !== start || !Array.isArray(goals) || goals.length !== goalBounds.length) throw new Error(invalidResponse);
  return { start, goals: goalBounds.map((bounds, index) => parseGoal(goals[index], bounds)) };
}

export async function requestWeekly(viewer: string): Promise<WeeklyBoard> {
  const assertViewer = () => {
    if (!viewer || readDeckySteamShortcutViewer() !== viewer) throw new Error("AC account changed");
  };
  assertViewer();
  const response = await callDeckyBackendMethod<unknown>("ac_cloud_request", "weekly", viewer, { action: "read", scoring: "ac" });
  assertViewer();
  if (!isRecord(response) || response["ok"] !== true) throw new Error("AC weekly challenges unavailable");
  const { now, weeks } = response;
  if (!hasKeys(response, ["ok", "now", "weeks"]) || !integerBetween(now, weekEpoch + weekMs, maxDate)
    || !Array.isArray(weeks) || weeks.length !== 2) throw new Error(invalidResponse);
  const current = now - (now - weekEpoch) % weekMs;
  return { now, weeks: [parseWeek(weeks[0], current), parseWeek(weeks[1], current - weekMs)] };
}
