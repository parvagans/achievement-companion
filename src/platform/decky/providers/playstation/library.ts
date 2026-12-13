import { callDeckyBackendMethod } from "../../decky-backend-bridge";
import { deckyDiagnosticLogger } from "../../decky-diagnostic-logger";
import { NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "../../decky-native-steam-achievement-conversion";
import { isNativeSteamShortcutOverview } from "../../decky-native-steam-achievement-contract";
import type { NativeSteamAchievementQueryAdapter, NativeSteamAchievementSet } from "../../decky-native-steam-achievement-queries";
import type { NativeSteamAchievement, NativeSteamAchievements } from "../../decky-native-steam-achievement-types";
import { withNativeHiddenAchievementDetails } from "../../decky-native-hidden-achievement-data";
import { isNativeTrophyGrade } from "../../decky-native-trophy-grade-icon";
import type { NetworkProfileTitle } from "../network-profile-model";
import { nativeSteamText, readNativeSteamLocale } from "../../native-localization";
import {
  readDeckyStorageText, removeDeckyStorageTextPreservingExisting, removeDeckyStorageTextsByPrefix,
  writeDeckyStorageTextPreservingExisting,
} from "../../storage";

export const psnRefreshIntervalMs = 60_000;
const npwrPattern = /^NPWR\d{5,8}_\d{2}$/u;
const imageHosts = new Set(["image.api.playstation.com", "psnobj.prod.dl.playstation.net", "image.playstation.com"]);

export interface PsnShortcut {
  readonly appId: number;
  readonly viewer: string;
  readonly title: string;
}

export interface PsnTitle {
  readonly npwr: string;
  readonly service: "trophy" | "trophy2";
  readonly title: string;
  readonly platforms: readonly string[];
  readonly selectedPlatform?: string;
}

const profileGrades = ["bronze", "silver", "gold", "platinum"] as const;
export interface PsnProfileTitle extends PsnTitle, NetworkProfileTitle {
  readonly earnedTrophies?: NonNullable<NetworkProfileTitle["trophyCounts"]>;
  readonly definedTrophies?: NonNullable<NetworkProfileTitle["trophyCounts"]>;
}

export function psnTitleKey(title: PsnTitle): string {
  return `${title.service}:${title.npwr}`;
}

interface PsnBinding extends PsnTitle {
  readonly account: string;
}

export interface PsnAccount {
  readonly id: string;
  readonly onlineId: string;
}

export interface PsnProjection {
  readonly title: string;
  readonly isPs5: boolean;
  readonly model: NativeSteamAchievements;
  readonly queryBase: NativeSteamAchievements;
  readonly querySubsets: readonly NativeSteamAchievementSet[];
}

export type PsnStatus = "ok" | "disconnected" | "reconnect" | "invalid-authorization" | "no-progress" | "rate-limited" | "unavailable";
interface BackendResult {
  readonly status: PsnStatus;
  readonly account?: PsnAccount;
  readonly authorizationUrl?: string;
  readonly state?: string;
  readonly titles?: readonly PsnTitle[];
  readonly data?: unknown;
}

async function request(action: string, viewer: string, fields: Record<string, unknown> = {}): Promise<BackendResult> {
  try {
    const result = await callDeckyBackendMethod<BackendResult | undefined>("playstation_network", {
      action, viewer, language: readNativeSteamLocale(), ...fields,
    });
    if (result !== undefined && result !== null && psnStatuses.has(result.status)) return result;
  } catch {
    // Keep saved progress if Decky is restarting or the provider is offline.
  }
  return { status: "unavailable" };
}

const psnStatuses = new Set<PsnStatus>(["ok", "disconnected", "reconnect", "invalid-authorization", "no-progress", "rate-limited", "unavailable"]);

function record(input: unknown): Record<string, unknown> | undefined {
  return typeof input === "object" && input !== null && !Array.isArray(input) ? input as Record<string, unknown> : undefined;
}

function readRecord(text: string | undefined): Record<string, unknown> | undefined {
  try { return text === undefined ? undefined : record(JSON.parse(text)); }
  catch { return undefined; }
}

const accountKey = (viewer: string) => `ac-psn-account-v1:${viewer}`;
const accountListeners = new Set<(viewer: string, identityChanged: boolean, reauthenticated: boolean) => void>();
const accounts = new Map<string, PsnAccount | undefined>();
const reconnectAccounts = new Set<string>();

function isAccount(account: unknown): account is PsnAccount {
  const value = record(account);
  return typeof value?.["id"] === "string" && /^\d{1,20}$/u.test(value["id"])
    && typeof value["onlineId"] === "string" && /^[A-Za-z0-9_-]{1,32}$/u.test(value["onlineId"]);
}

export function readPsnAccount(viewer: string): PsnAccount | undefined {
  if (accounts.has(viewer)) return accounts.get(viewer);
  const saved = readRecord(readDeckyStorageText(accountKey(viewer)));
  return isAccount(saved) ? saved : undefined;
}

export function psnNeedsReconnect(viewer: string): boolean {
  return reconnectAccounts.has(viewer);
}

function updateAccount(viewer: string, account: PsnAccount | undefined, reconnect = false, force = false): void {
  const previous = readPsnAccount(viewer);
  const identityChanged = previous?.id !== account?.id;
  const changed = identityChanged || previous?.onlineId !== account?.onlineId || psnNeedsReconnect(viewer) !== reconnect;
  if (!changed && !force) return;
  accounts.set(viewer, account);
  if (reconnect) reconnectAccounts.add(viewer);
  else reconnectAccounts.delete(viewer);
  if (identityChanged || previous?.onlineId !== account?.onlineId) {
    if (account) writeDeckyStorageTextPreservingExisting(accountKey(viewer), JSON.stringify(account));
    else removeDeckyStorageTextPreservingExisting(accountKey(viewer));
  }
  if (force || identityChanged) clearRemoteForViewer(viewer);
  if (identityChanged || force) pendingPlayHistory.delete(viewer);
  accountListeners.forEach(listener => listener(viewer, identityChanged, account !== undefined && force));
}

export function subscribePsnAccount(listener: (viewer: string, identityChanged: boolean, reauthenticated: boolean) => void): () => void {
  accountListeners.add(listener);
  return () => { accountListeners.delete(listener); };
}

export interface PsnBrowserSession {
  readonly authorizationUrl: string;
  readonly state: string;
}

export async function beginPsnBrowserSignIn(viewer: string): Promise<PsnBrowserSession | undefined> {
  const result = await request("begin-sign-in", viewer);
  if (result.status !== "ok" || typeof result.authorizationUrl !== "string"
      || typeof result.state !== "string" || !/^[A-Za-z0-9_-]{32}$/u.test(result.state)) return undefined;
  try {
    const url = new URL(result.authorizationUrl);
    if (url.origin === "https://ca.account.sony.com" && url.pathname === "/api/authz/v3/oauth/authorize"
        && url.searchParams.get("state") === result.state) {
      return { authorizationUrl: url.href, state: result.state };
    }
  } catch {
    // A malformed URL cannot start a login.
  }
  return undefined;
}

export async function cancelPsnBrowserSignIn(viewer: string, state: string): Promise<void> {
  await request("cancel-sign-in", viewer, { state });
}

export async function finishPsnBrowserSignIn(viewer: string, state: string, authorizationCode: string): Promise<PsnStatus> {
  const result = await request("finish-sign-in", viewer, { state, authorizationCode });
  if (result.status !== "ok") return result.status;
  if (!isAccount(result.account)) return "unavailable";
  updateAccount(viewer, result.account, false, true);
  removeDeckyStorageTextPreservingExisting(`ac-psray-default-online-id:${viewer}`);
  removeDeckyStorageTextsByPrefix(`ac-psray-trophies-v1:${viewer}:`);
  return "ok";
}

export async function loadPsnAccountStatus(viewer: string): Promise<void> {
  const result = await request("status", viewer);
  if (result.status === "disconnected") updateAccount(viewer, undefined);
  else if (isAccount(result.account)) updateAccount(viewer, result.account, result.status === "reconnect");
}

export async function disconnectPsnAccount(viewer: string): Promise<boolean> {
  const result = await request("disconnect", viewer);
  if (result.status !== "disconnected") return false;
  removeDeckyStorageTextsByPrefix(bindingPrefix(viewer));
  removeDeckyStorageTextPreservingExisting(profileLibraryKey(viewer));
  removeDeckyStorageTextPreservingExisting(playHistoryKey(viewer));
  removeDeckyStorageTextPreservingExisting(`ac-psray-default-online-id:${viewer}`);
  updateAccount(viewer, undefined, false, true);
  return true;
}

function isTitle(input: unknown): input is PsnTitle {
  const title = record(input);
  return typeof title?.["npwr"] === "string" && npwrPattern.test(title["npwr"])
    && (title["service"] === "trophy" || title["service"] === "trophy2")
    && typeof title["title"] === "string" && title["title"].trim() !== ""
    && Array.isArray(title["platforms"]) && title["platforms"].every(platform => typeof platform === "string")
    && (title["selectedPlatform"] === undefined || (typeof title["selectedPlatform"] === "string"
      && title["platforms"].includes(title["selectedPlatform"])));
}

export function readPreviousPsnTitle(shortcut: PsnShortcut): { title: string; npwr: string } | undefined {
  const old = readRecord(readDeckyStorageText(`ac-psray-binding-v1:${shortcut.viewer}:${shortcut.appId}`));
  if (typeof old?.["npwr"] === "string" && npwrPattern.test(old["npwr"]) && typeof old["title"] === "string") {
    return { title: old["title"], npwr: old["npwr"] };
  }
  return undefined;
}

export async function searchPsnTitles(shortcut: PsnShortcut, title: string): Promise<readonly PsnTitle[] | PsnStatus> {
  const account = readPsnAccount(shortcut.viewer);
  if (account === undefined) return "disconnected";
  const old = readPreviousPsnTitle(shortcut);
  const result = await request("search", shortcut.viewer, {
    account: account.id, query: title.trim(), ...(old?.title === title.trim() ? { npwr: old.npwr } : {}),
  });
  reportAccountResult(shortcut.viewer, account, result.status);
  if (result.status !== "ok") return result.status;
  return Array.isArray(result.titles) ? result.titles.filter(isTitle) : "unavailable";
}

function imageUrl(input: unknown): string {
  if (typeof input === "string" && input.length <= 2048) {
    try {
      const url = new URL(input);
      if (url.protocol === "https:" && imageHosts.has(url.hostname) && !url.username && !url.password && !url.port) return url.href;
    } catch { /* Missing artwork is allowed. */ }
  }
  return "";
}

const profileLibraryKey = (viewer: string) => `ac-psn-profile-library-v1:${viewer}`;
const playHistoryKey = (viewer: string) => `ac-psn-play-history-v1:${viewer}`;
const hiddenTitlesKey = (viewer: string, account: string) => `ac-psn-hidden-titles-v1:${viewer}:${account}`;
const profileTitleKeyPattern = /^(?:trophy|trophy2):NPWR\d{5,8}_\d{2}$/u;

const pendingPlayHistory = new Map<string, { account: string; result: Promise<ReadonlyMap<string, number> | undefined> }>();

function parsePlayHistory(input: unknown): Map<string, number> {
  const dates = record(input);
  const entries = dates === undefined ? [] : Object.entries(dates);
  return new Map(entries.filter((entry): entry is [string, number] => {
    const [title, date] = entry;
    return profileTitleKeyPattern.test(title) && typeof date === "number" && Number.isSafeInteger(date) && date > 0;
  }));
}

export function readPsnPlayHistory(viewer: string): ReadonlyMap<string, number> {
  const account = readPsnAccount(viewer);
  const saved = readRecord(readDeckyStorageText(playHistoryKey(viewer)));
  return parsePlayHistory(account !== undefined && saved?.["account"] === account.id ? saved["dates"] : undefined);
}

export async function refreshPsnPlayHistory(viewer: string): Promise<ReadonlyMap<string, number> | undefined> {
  const account = readPsnAccount(viewer);
  if (account === undefined) return undefined;
  const pending = pendingPlayHistory.get(viewer);
  if (pending?.account === account.id) return pending.result;
  const result = request("play-history", viewer, { account: account.id }).then(response => {
    if (response.status !== "ok" || readPsnAccount(viewer)?.id !== account.id
      || pendingPlayHistory.get(viewer)?.result !== result) return undefined;
    const dates = new Map(readPsnPlayHistory(viewer));
    parsePlayHistory(response.data).forEach((date, title) => dates.set(title, date));
    writeDeckyStorageTextPreservingExisting(playHistoryKey(viewer), JSON.stringify({ account: account.id, dates: Object.fromEntries(dates) }));
    return dates;
  });
  pendingPlayHistory.set(viewer, { account: account.id, result });
  try { return await result; }
  finally { if (pendingPlayHistory.get(viewer)?.result === result) pendingPlayHistory.delete(viewer); }
}

function trophyCounts(input: unknown): PsnProfileTitle["trophyCounts"] {
  const counts = record(input);
  if (counts === undefined || !profileGrades.every(grade => isTrophyId(counts[grade]) && counts[grade] <= 10_000)) return undefined;
  return { bronze: counts["bronze"] as number, silver: counts["silver"] as number, gold: counts["gold"] as number, platinum: counts["platinum"] as number };
}

function parsePsnProfileTitles(input: unknown): readonly PsnProfileTitle[] | undefined {
  if (!Array.isArray(input) || input.length > 10_000) return undefined;
  const titles = new Map<string, PsnProfileTitle>();
  for (const raw of input) {
    if (!isTitle(raw)) continue;
    const data = record(raw)!;
    const id = psnTitleKey(raw);
    if (titles.has(id)) continue;
    const artwork = imageUrl(data["artworkUrl"]);
    const earnedTrophies = trophyCounts(data["earnedTrophies"]);
    const definedTrophies = trophyCounts(data["definedTrophies"]);
    const earned = earnedTrophies === undefined ? undefined : profileGrades.reduce((sum, grade) => sum + earnedTrophies[grade], 0);
    const total = definedTrophies === undefined ? undefined : profileGrades.reduce((sum, grade) => sum + definedTrophies[grade], 0);
    titles.set(id, { id, npwr: raw.npwr, service: raw.service, title: raw.title, platforms: raw.platforms,
      ...(artwork ? { artworkUrl: artwork } : {}),
      ...(earnedTrophies === undefined || earned === undefined ? {} : { earnedTrophies, trophyCounts: earnedTrophies, earnedAchievements: earned }),
      ...(definedTrophies === undefined || total === undefined || (earned ?? 0) > total
        || (earnedTrophies !== undefined && profileGrades.some(grade => earnedTrophies[grade] > definedTrophies[grade]))
        ? {} : { definedTrophies, totalAchievements: total }),
    });
  }
  return Array.from(titles.values());
}

export function readSavedPsnProfileTitles(viewer: string): readonly PsnProfileTitle[] | undefined {
  const account = readPsnAccount(viewer);
  const saved = readRecord(readDeckyStorageText(profileLibraryKey(viewer)));
  return account !== undefined && saved?.["account"] === account.id ? parsePsnProfileTitles(saved["titles"]) : undefined;
}

type ProfileLibraryResult = readonly PsnProfileTitle[] | Exclude<PsnStatus, "ok">;
const pendingProfileLibraries = new Map<string, Promise<ProfileLibraryResult>>();

export async function refreshPsnProfileTitles(viewer: string, force: boolean): Promise<ProfileLibraryResult> {
  const account = readPsnAccount(viewer);
  if (account === undefined) return "disconnected";
  const key = `${viewer}:${account.id}:${readNativeSteamLocale()}`;
  const pending = pendingProfileLibraries.get(key);
  if (pending !== undefined) return pending;
  const refresh = (async (): Promise<ProfileLibraryResult> => {
    const result = await request("library", viewer, { account: account.id, force });
    if (readPsnAccount(viewer)?.id !== account.id) return "disconnected";
    reportAccountResult(viewer, account, result.status);
    if (result.status !== "ok") return result.status;
    const titles = parsePsnProfileTitles(result.titles);
    if (titles === undefined) return "unavailable";
    writeDeckyStorageTextPreservingExisting(profileLibraryKey(viewer), JSON.stringify({ account: account.id, titles }));
    return titles;
  })();
  pendingProfileLibraries.set(key, refresh);
  try { return await refresh; }
  finally { if (pendingProfileLibraries.get(key) === refresh) pendingProfileLibraries.delete(key); }
}

export function readHiddenPsnTitles(viewer: string): readonly { readonly id: string; readonly title: string }[] {
  const account = readPsnAccount(viewer);
  if (account === undefined) return [];
  const data = readRecord(readDeckyStorageText(hiddenTitlesKey(viewer, account.id)));
  if (!Array.isArray(data?.["titles"])) return [];
  return data["titles"].flatMap(raw => {
    const item = record(raw);
    return typeof item?.["id"] === "string" && profileTitleKeyPattern.test(item["id"]) && typeof item["title"] === "string"
      ? [{ id: item["id"], title: item["title"] }] : [];
  });
}

export function setPsnTitleHidden(viewer: string, game: { readonly id: string; readonly title: string }, hide: boolean): boolean {
  const account = readPsnAccount(viewer);
  if (account === undefined || !profileTitleKeyPattern.test(game.id)) return false;
  const titles = readHiddenPsnTitles(viewer).filter(title => title.id !== game.id);
  if (hide) titles.push({ id: game.id, title: game.title });
  return writeDeckyStorageTextPreservingExisting(hiddenTitlesKey(viewer, account.id), JSON.stringify({ titles }));
}

function model(rows: readonly NativeSteamAchievement[]): NativeSteamAchievements {
  const earned = rows.filter(row => row.bAchieved).sort((a, b) => b.rtUnlocked - a.rtUnlocked);
  return {
    nAchieved: earned.length, nTotal: rows.length, vecHighlight: earned, vecAchievedHidden: [],
    vecUnachieved: rows.filter(row => !row.bAchieved),
  };
}

function isTrophyId(id: unknown): id is number {
  return typeof id === "number" && Number.isSafeInteger(id) && id >= 0;
}

export function projectPsnTrophies(input: unknown, title: PsnTitle): PsnProjection | undefined {
  const payload = record(input);
  const definitions = payload?.["trophies"];
  const progress = payload?.["earned"];
  const groups = payload?.["groups"];
  if (!Array.isArray(definitions) || !Array.isArray(progress) || !Array.isArray(groups)
    || definitions.length === 0 || definitions.length !== progress.length) return undefined;
  const earned = new Map<number, Record<string, unknown>>();
  for (const raw of progress) {
    const row = record(raw);
    const id = row?.["trophyId"];
    if (!isTrophyId(id) || row === undefined || typeof row["earned"] !== "boolean" || earned.has(id)) return undefined;
    earned.set(id, row);
  }
  const names = new Map<string, string>();
  for (const raw of groups) {
    const group = record(raw);
    if (typeof group?.["trophyGroupId"] === "string" && typeof group["trophyGroupName"] === "string") {
      names.set(group["trophyGroupId"], group["trophyGroupName"]);
    }
  }
  const grouped = new Map<string, NativeSteamAchievement[]>();
  const rowIds = new Set<number>();
  const rows: NativeSteamAchievement[] = [];
  for (const raw of definitions) {
    const trophy = record(raw);
    const id = trophy?.["trophyId"];
    const group = trophy?.["trophyGroupId"] ?? (names.size <= 1 ? "default" : undefined);
    const unlockedRow = isTrophyId(id) ? earned.get(id) : undefined;
    if (trophy === undefined || !isTrophyId(id) || rowIds.has(id) || unlockedRow === undefined
      || typeof group !== "string" || !/^(?:default|(?!000)\d{3})$/u.test(group)
      || typeof trophy["trophyName"] !== "string" || !isNativeTrophyGrade(trophy["trophyType"])
      || typeof trophy["trophyHidden"] !== "boolean") return undefined;
    const unlocked = unlockedRow["earned"] === true;
    const hidden = trophy["trophyHidden"] && !unlocked;
    const date = unlockedRow["earnedDateTime"];
    const time = typeof date === "string" ? Date.parse(date) / 1000 : NaN;
    const rate = numericValue(unlockedRow["trophyEarnedRate"]);
    const goal = numericValue(trophy["trophyProgressTargetValue"]);
    const current = numericValue(unlockedRow["progress"]);
    const tracksProgress = goal !== undefined && goal > 0 && current !== undefined && current >= 0;
    const progressRate = numericValue(unlockedRow["progressRate"]);
    const psnProgress = hidden || unlocked || title.service !== "trophy2" ? undefined
      : progressRate !== undefined && progressRate >= 0 && progressRate <= 100 ? progressRate / 100
        : tracksProgress ? Math.min(current / goal, 1) : undefined;
    const row: NativeSteamAchievement = {
      strID: `psn:${id}`, trophyGrade: trophy["trophyType"], bAchieved: unlocked, bHidden: trophy["trophyHidden"],
      strName: hidden ? nativeSteamText("hiddenTrophy") : trophy["trophyName"],
      strDescription: !hidden && typeof trophy["trophyDetail"] === "string" ? trophy["trophyDetail"] : "",
      strImage: hidden ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : imageUrl(trophy["trophyIconUrl"]),
      rtUnlocked: unlocked && Number.isFinite(time) && time > 0 ? Math.floor(time) : 0,
      flMinProgress: 0,
      flCurrentProgress: tracksProgress ? unlocked ? goal : Math.min(current, goal) : unlocked ? 1 : 0,
      flMaxProgress: tracksProgress ? goal : 1,
      ...(psnProgress === undefined ? {} : { psnProgress }),
      ...(rate !== undefined && rate >= 0 && rate <= 100 ? { flAchieved: rate } : {}),
    };
    withNativeHiddenAchievementDetails(row, { title: trophy["trophyName"], description: trophy["trophyDetail"] ?? "" },
      imageUrl(trophy["trophyIconUrl"]), trophy["trophyType"]);
    rowIds.add(id);
    rows.push(row);
    const groupRows = grouped.get(group);
    if (groupRows) groupRows.push(row);
    else grouped.set(group, [row]);
  }
  const base = grouped.get("default");
  if (base === undefined) return undefined;
  const subsets = Array.from(grouped.entries()).filter(([id]) => id !== "default")
    .sort(([a], [b]) => Number(a) - Number(b)).map(([id, groupRows]) => ({
      id: Number(id), name: names.get(id) || nativeSteamText("trophyGroup", { id: Number(id) }), model: model(groupRows),
    }));
  const isPs5 = title.platforms.includes("PS5") && title.service === "trophy2"
    && (title.selectedPlatform === undefined ? title.platforms.length === 1 : title.selectedPlatform === "PS5");
  return { title: title.title, isPs5, model: model(rows), queryBase: model(base), querySubsets: subsets };
}

function numericValue(input: unknown): number | undefined {
  const value = typeof input === "string" && input.trim() !== "" ? Number(input) : input;
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

const bindingPrefix = (viewer: string) => `ac-psn-link-v1:${viewer}:`;
const bindingKey = (appId: number, viewer: string) => `${bindingPrefix(viewer)}${appId}`;
const identity = (binding: PsnBinding) => JSON.stringify([binding.account, binding.npwr, binding.service, binding.selectedPlatform]);

interface SavedLink {
  readonly binding: PsnBinding;
  readonly data: unknown;
  projection?: PsnProjection | undefined;
}
const links = new Map<string, { text: string | undefined; link: SavedLink | undefined }>();

function readLink(appId: number, viewer: string): SavedLink | undefined {
  const key = bindingKey(appId, viewer);
  const text = readDeckyStorageText(key);
  let cached = links.get(key);
  if (cached?.text !== text) {
    const saved = readRecord(text);
    const binding = saved?.["binding"];
    const link = saved && isTitle(binding) && "account" in binding && typeof binding.account === "string"
      ? { binding: binding as PsnBinding, data: saved["data"] } : undefined;
    cached = { text, link };
    if (links.size >= 24) links.clear();
    links.set(key, cached);
  }
  const link = cached?.link;
  return link?.binding.account === readPsnAccount(viewer)?.id ? link : undefined;
}

export function readPsnBinding(appId: number, viewer: string): PsnBinding | undefined {
  return readLink(appId, viewer)?.binding;
}

export function readPsnLinkedShortcuts(viewer: string): ReadonlyMap<string, number> {
  type Overview = { readonly appid?: number };
  const appStore = (globalThis as { appStore?: { GetAllApps?(): Iterable<Overview>; allApps?: Iterable<Overview> } }).appStore;
  const shortcuts = new Map<string, number>();
  try {
    for (const app of appStore?.GetAllApps?.() ?? appStore?.allApps ?? []) {
      const { appid } = app;
      if (typeof appid !== "number" || !isNativeSteamShortcutOverview(app, appid)) continue;
      const binding = readPsnBinding(appid, viewer);
      if (binding === undefined) continue;
      const key = psnTitleKey(binding);
      if (!shortcuts.has(key)) shortcuts.set(key, appid);
    }
  } catch { /* Missing Steam library data leaves the rows read only. */ }
  return shortcuts;
}

export function readSavedPsnProgress(appId: number, viewer: string): PsnProjection | undefined {
  const saved = readLink(appId, viewer);
  if (saved === undefined) return undefined;
  return saved.projection ??= projectPsnTrophies(saved.data, saved.binding);
}

type Failure = Exclude<PsnStatus, "ok" | "invalid-token"> | "save-failed";
type Result = PsnProjection | Failure;
type RemoteResult = Failure | { readonly projection: PsnProjection; readonly data: unknown };
interface CacheEntry {
  readonly viewer: string;
  readonly request: Promise<RemoteResult>;
  pending: boolean;
  startedAt: number;
  until: number;
  failed: boolean;
  rateLimited: boolean;
}
const remote = new Map<string, CacheEntry>();
const listeners = new Set<(appId: number, progressOnly: boolean) => void>();

export function subscribePsnBinding(listener: (appId: number, progressOnly: boolean) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function clearRemoteForViewer(viewer: string): void {
  remote.forEach((entry, key) => { if (entry.viewer === viewer) remote.delete(key); });
}

export function retryPsnOnReconnect(): void {
  remote.forEach((entry, key) => { if (entry.failed && !entry.rateLimited) remote.delete(key); });
}

function reportAccountResult(viewer: string, account: PsnAccount, status: PsnStatus): void {
  if (readPsnAccount(viewer)?.id !== account.id) return;
  if (status === "reconnect" || status === "ok") updateAccount(viewer, account, status === "reconnect");
  if (status === "disconnected") updateAccount(viewer, undefined);
}

function readRemote(appId: number, viewer: string, binding: PsnBinding, entryPoint: string, force = false): Promise<RemoteResult> {
  const key = JSON.stringify([viewer, identity(binding), readNativeSteamLocale()]);
  const now = Date.now();
  const cached = remote.get(key);
  if (cached?.pending || (cached && (force && !cached.rateLimited ? cached.startedAt + 3_000 > now : cached.until > now))) {
    return cached.request;
  }
  const account = readPsnAccount(viewer);
  if (account?.id !== binding.account) return Promise.resolve("disconnected");
  const load = async (): Promise<RemoteResult> => {
    const result = await request("trophies", viewer, { account: binding.account, npwr: binding.npwr, service: binding.service });
    if (remote.get(key)?.request === pending.request) reportAccountResult(viewer, account, result.status);
    const projection = result.status === "ok" ? projectPsnTrophies(result.data, binding) : undefined;
    const outcome: RemoteResult = projection !== undefined ? { projection, data: result.data }
      : result.status === "ok" || result.status === "invalid-authorization" ? "unavailable" : result.status;
    void deckyDiagnosticLogger.record({
      event: typeof outcome === "object" ? "resource_refresh_completed" : "resource_refresh_failed",
      providerId: "psn", resource: "playstation-trophies", entryPoint, appId: String(appId), gameId: binding.npwr,
      ...(typeof outcome === "object" ? { source: "live" } : { errorKind: outcome }),
    });
    return outcome;
  };
  if (remote.size >= 24) {
    remote.forEach((entry, key) => { if (!entry.pending && entry.until <= now) remote.delete(key); });
    if (remote.size >= 24) {
      const expired = Array.from(remote.entries()).find(([, entry]) => !entry.pending);
      if (expired) remote.delete(expired[0]);
    }
  }
  const pending: CacheEntry = { viewer, startedAt: now, until: 0, pending: true, failed: false, rateLimited: false, request: load() };
  remote.set(key, pending);
  void pending.request.then(result => {
    pending.pending = false;
    pending.failed = typeof result === "string";
    pending.rateLimited = result === "rate-limited";
    pending.until = Date.now() + (result === "rate-limited" ? 5 * 60_000 : psnRefreshIntervalMs);
  });
  return pending.request;
}

function isBound(appId: number, viewer: string, binding: PsnBinding): boolean {
  const current = readPsnBinding(appId, viewer);
  return current !== undefined && identity(current) === identity(binding);
}

function persistProgress(appId: number, viewer: string, binding: PsnBinding, data: unknown): boolean {
  if (!isBound(appId, viewer, binding)) return false;
  const key = bindingKey(appId, viewer);
  const text = JSON.stringify({ binding, data });
  return readDeckyStorageText(key) !== text && writeDeckyStorageTextPreservingExisting(key, text);
}

export async function loadPsnRunningProjection(appId: number, viewer: string, force = false): Promise<PsnProjection | undefined> {
  const binding = readPsnBinding(appId, viewer);
  if (binding === undefined) return undefined;
  const result = await readRemote(appId, viewer, binding, "steam-overlay", force);
  if (!isBound(appId, viewer, binding)) return undefined;
  if (typeof result === "string") return readSavedPsnProgress(appId, viewer);
  persistProgress(appId, viewer, binding, result.data);
  return result.projection;
}

export async function reloadPsnProgress(appId: number, viewer: string, isCurrent: () => boolean): Promise<Result> {
  const binding = readPsnBinding(appId, viewer);
  if (binding === undefined || !isCurrent()) return "save-failed";
  const result = await readRemote(appId, viewer, binding, "native-game-page", true);
  if (!isCurrent() || !isBound(appId, viewer, binding)) return "save-failed";
  if (typeof result === "string") return result;
  if (persistProgress(appId, viewer, binding, result.data)) listeners.forEach(listener => listener(appId, true));
  return result.projection;
}

export async function savePsnBinding(shortcut: PsnShortcut, title: PsnTitle, isCurrent: () => boolean): Promise<Result> {
  const { appId, viewer } = shortcut;
  const account = readPsnAccount(viewer);
  if (!isCurrent() || account === undefined || !isTitle(title)) return "save-failed";
  const binding: PsnBinding = { ...title, account: account.id };
  const expected = readDeckyStorageText(bindingKey(appId, viewer));
  const result = await readRemote(appId, viewer, binding, "native-game-page", true);
  if (typeof result === "string") return result;
  if (!isCurrent() || readPsnAccount(viewer)?.id !== account.id || expected !== readDeckyStorageText(bindingKey(appId, viewer))
    || !writeDeckyStorageTextPreservingExisting(bindingKey(appId, viewer), JSON.stringify({ binding, data: result.data }))) return "save-failed";
  removeDeckyStorageTextPreservingExisting(`ac-psray-binding-v1:${viewer}:${appId}`);
  removeDeckyStorageTextPreservingExisting(`ac-psray-trophies-v1:${viewer}:${appId}`);
  listeners.forEach(listener => listener(appId, false));
  return result.projection;
}

export function removePsnBinding(shortcut: PsnShortcut): boolean {
  if (!removeDeckyStorageTextPreservingExisting(bindingKey(shortcut.appId, shortcut.viewer))) return false;
  listeners.forEach(listener => listener(shortcut.appId, false));
  return true;
}

interface LibraryScope extends Pick<PsnShortcut, "appId" | "viewer"> {
  readonly identity: string;
  readonly isCurrent: () => boolean;
  readonly reload?: boolean;
}
let active: { readonly scope: LibraryScope; projection?: PsnProjection | undefined; retryAfter: number; pending: boolean } | undefined;
const libraryListeners = new Set<() => void>();
let libraryNotificationQueued = false;

function notifyPsnLibrary(): void {
  if (libraryNotificationQueued) return;
  libraryNotificationQueued = true;
  queueMicrotask(() => {
    libraryNotificationQueued = false;
    libraryListeners.forEach(listener => listener());
  });
}

export function subscribePsnLibrary(listener: () => void): () => void {
  libraryListeners.add(listener);
  return () => { libraryListeners.delete(listener); };
}

export function clearPsnLibrary(): void {
  if (active === undefined) return;
  active = undefined;
  notifyPsnLibrary();
}

export function readPsnLibrary(appId: number): PsnProjection | undefined {
  return active?.scope.appId === appId && active.scope.isCurrent() ? active.projection : undefined;
}

export function loadPsnLibrary(scope: LibraryScope, onReady: (projection: PsnProjection) => void): void {
  const { appId, viewer } = scope;
  let entry = active;
  if (entry?.scope.appId !== appId || entry.scope.identity !== scope.identity
    || entry.scope.viewer !== viewer || !entry.scope.isCurrent()) {
    const saved = readSavedPsnProgress(appId, viewer);
    const next = { scope, projection: saved, retryAfter: 0, pending: false };
    entry = active = next;
    notifyPsnLibrary();
    if (saved !== undefined) queueMicrotask(() => { if (next === active && scope.isCurrent()) onReady(saved); });
  }
  if (entry.pending || (!scope.reload && entry.retryAfter > Date.now())) return;
  const binding = readPsnBinding(appId, viewer);
  if (binding === undefined) return;
  const target = entry;
  target.pending = true;
  void readRemote(appId, viewer, binding, "native-game-page", scope.reload).then(result => {
    target.pending = false;
    target.retryAfter = Date.now() + psnRefreshIntervalMs;
    if (typeof result === "string" || !isBound(appId, viewer, binding)) return;
    persistProgress(appId, viewer, binding, result.data);
    if (target !== active || !scope.isCurrent()) return;
    if (target.projection !== result.projection && JSON.stringify(target.projection) !== JSON.stringify(result.projection)) {
      target.projection = result.projection;
      notifyPsnLibrary();
      onReady(result.projection);
    }
  });
}

export const psnQueryAdapter: NativeSteamAchievementQueryAdapter = {
  // Sony starts at zero while Steam's injected query keys must be positive.
  key: row => /^psn:\d+$/u.test(row.strID) ? Number(row.strID.slice(4)) + 1 : undefined,
  achievedIcon: row => row.strImage,
  unachievedIcon: row => row.bHidden ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : row.strImage,
  includeGlobalPercentages: true,
};
