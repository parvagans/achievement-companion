import {
  getPsnTitleLinkPlatforms, readPsnTrophyStyle, isPsnAccount, isPsnTitle, isPsnTitleId, isPsnTitleKey, parsePsnPlayHistory, parsePsnProfileTitles, psnTitleKey, readPsnRecord,
  type PsnAccount, type PsnProfileTitle, type PsnTitle,
} from "../../../../providers/playstation/model";
import { callDeckyBackendMethod } from "../../decky-backend-bridge";
import { deckyDiagnosticLogger } from "../../decky-diagnostic-logger";
import { tracePsnNativeDiagnostic } from "../../decky-psn-native-diagnostics";
import { isNativeSteamShortcutOverview } from "../../decky-native-steam-achievement-contract";
import { readNativeSteamLocale } from "../../native-localization";
import {
  readDeckyStorageText, removeDeckyStorageTextPreservingExisting, removeDeckyStorageTextsByPrefix,
  writeDeckyStorageTextPreservingExisting,
} from "../../storage";
import { projectPsnTrophies, projectPsnTrophyCollection, type PsnProjection } from "./projection";

export { psnTitleKey } from "../../../../providers/playstation/model";
export type { PsnAccount, PsnProfileTitle, PsnTitle } from "../../../../providers/playstation/model";
export { projectPsnTrophies, psnQueryAdapter } from "./projection";
export type { PsnProjection } from "./projection";

export const psnRefreshIntervalMs = 60_000;
export interface PsnShortcut {
  readonly appId: number;
  readonly viewer: string;
  readonly title: string;
}

interface PsnBinding extends PsnTitle {
  readonly account: string;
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

async function request(action: string, viewer: string, fields: Record<string, unknown> = {}, appId?: number): Promise<BackendResult> {
  const started = Date.now();
  let response: BackendResult = { status: "unavailable" };
  try {
    const result = await callDeckyBackendMethod<BackendResult | undefined>("playstation_network", {
      action, viewer, language: readNativeSteamLocale(), ...fields,
    });
    if (result !== undefined && result !== null && psnStatuses.has(result.status)) response = result;
  } catch {
    // Keep saved progress if Decky is restarting or the provider is offline.
  }
  tracePsnNativeDiagnostic("psn-request", response.status, {
    appId, operation: action, durationMs: Date.now() - started, count: Array.isArray(response.titles) ? response.titles.length : undefined,
  });
  return response;
}

const psnStatuses = new Set<PsnStatus>(["ok", "disconnected", "reconnect", "invalid-authorization", "no-progress", "rate-limited", "unavailable"]);

function readRecord(text: string | undefined): Record<string, unknown> | undefined {
  try { return text === undefined ? undefined : readPsnRecord(JSON.parse(text)); }
  catch { return undefined; }
}

const accountKey = (viewer: string) => `ac-psn-account-v1:${viewer}`;
const accountListeners = new Set<(viewer: string, identityChanged: boolean, reauthenticated: boolean) => void>();
const accounts = new Map<string, PsnAccount | undefined>();
const reconnectAccounts = new Set<string>();

export function readPsnAccount(viewer: string): PsnAccount | undefined {
  if (accounts.has(viewer)) return accounts.get(viewer);
  const saved = readRecord(readDeckyStorageText(accountKey(viewer)));
  return isPsnAccount(saved) ? saved : undefined;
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
  return applySignIn(viewer, await request("finish-sign-in", viewer, { state, authorizationCode }));
}

export async function connectPsnWithToken(viewer: string, npssoToken: string): Promise<PsnStatus> {
  const token = npssoToken.trim();
  if (!/^[A-Za-z0-9_-]{64}$/u.test(token)) return "invalid-authorization";
  return applySignIn(viewer, await request("manual-sign-in", viewer, { npssoToken: token }));
}

function applySignIn(viewer: string, result: BackendResult): PsnStatus {
  if (result.status !== "ok") return result.status;
  if (!isPsnAccount(result.account)) return "unavailable";
  updateAccount(viewer, result.account, false, true);
  removeDeckyStorageTextPreservingExisting(`ac-psray-default-online-id:${viewer}`);
  removeDeckyStorageTextsByPrefix(`ac-psray-trophies-v1:${viewer}:`);
  return "ok";
}

export async function loadPsnAccountStatus(viewer: string): Promise<void> {
  const result = await request("status", viewer);
  if (result.status === "disconnected") updateAccount(viewer, undefined);
  else if (isPsnAccount(result.account)) updateAccount(viewer, result.account, result.status === "reconnect");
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

export function readPreviousPsnTitle(shortcut: PsnShortcut): { title: string; npwr: string } | undefined {
  const old = readRecord(readDeckyStorageText(`ac-psray-binding-v1:${shortcut.viewer}:${shortcut.appId}`));
  if (old !== undefined && isPsnTitleId(old["npwr"]) && typeof old["title"] === "string") {
    return { title: old["title"], npwr: old["npwr"] };
  }
  return undefined;
}

export async function searchPsnTitles(shortcut: PsnShortcut, title: string): Promise<readonly PsnTitle[] | PsnStatus> {
  const { appId, viewer } = shortcut;
  const account = readPsnAccount(viewer);
  if (account === undefined) {
    tracePsnNativeDiagnostic("search", "disconnected", { appId });
    return "disconnected";
  }
  const old = readPreviousPsnTitle(shortcut);
  const result = await request("search", viewer, {
    account: account.id, query: title.trim(), ...(old?.title === title.trim() ? { npwr: old.npwr } : {}),
  }, appId);
  reportAccountResult(viewer, account, result.status);
  if (result.status !== "ok") return result.status;
  if (!Array.isArray(result.titles)) {
    tracePsnNativeDiagnostic("search", "invalid-results", { appId });
    return "unavailable";
  }
  const titles = result.titles.filter(isPsnTitle);
  tracePsnNativeDiagnostic("search", titles.length > 0 ? "results" : "empty", { appId, count: titles.length });
  return titles;
}

const profileLibraryKey = (viewer: string) => `ac-psn-profile-library-v1:${viewer}`;
const playHistoryKey = (viewer: string) => `ac-psn-play-history-v1:${viewer}`;
const hiddenTitlesKey = (viewer: string, account: string) => `ac-psn-hidden-titles-v1:${viewer}:${account}`;
const pendingPlayHistory = new Map<string, { account: string; result: Promise<ReadonlyMap<string, number> | undefined> }>();

export function readPsnPlayHistory(viewer: string): ReadonlyMap<string, number> {
  const account = readPsnAccount(viewer);
  const saved = readRecord(readDeckyStorageText(playHistoryKey(viewer)));
  return parsePsnPlayHistory(account !== undefined && saved?.["account"] === account.id ? saved["dates"] : undefined);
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
    parsePsnPlayHistory(response.data).forEach((date, title) => dates.set(title, date));
    writeDeckyStorageTextPreservingExisting(playHistoryKey(viewer), JSON.stringify({ account: account.id, dates: Object.fromEntries(dates) }));
    return dates;
  });
  pendingPlayHistory.set(viewer, { account: account.id, result });
  try { return await result; }
  finally { if (pendingPlayHistory.get(viewer)?.result === result) pendingPlayHistory.delete(viewer); }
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
    const item = readPsnRecord(raw);
    return typeof item?.["id"] === "string" && isPsnTitleKey(item["id"]) && typeof item["title"] === "string"
      ? [{ id: item["id"], title: item["title"] }] : [];
  });
}

export function setPsnTitleHidden(viewer: string, game: { readonly id: string; readonly title: string }, hide: boolean): boolean {
  const account = readPsnAccount(viewer);
  if (account === undefined || !isPsnTitleKey(game.id)) return false;
  const titles = readHiddenPsnTitles(viewer).filter(title => title.id !== game.id);
  if (hide) titles.push({ id: game.id, title: game.title });
  return writeDeckyStorageTextPreservingExisting(hiddenTitlesKey(viewer, account.id), JSON.stringify({ titles }));
}

const bindingPrefix = (viewer: string) => `ac-psn-link-v1:${viewer}:`;
const bindingKey = (appId: number, viewer: string) => `${bindingPrefix(viewer)}${appId}`;
const identity = (binding: PsnBinding) => JSON.stringify([binding.account, binding.npwr, binding.service, binding.selectedPlatform]);

interface SavedSet {
  readonly binding: PsnBinding;
  readonly data: unknown;
}

interface SavedLink extends SavedSet {
  readonly additional?: readonly SavedSet[];
  readonly collectionTitle?: string;
  projection?: PsnProjection | undefined;
}

function readSavedSet(input: unknown): SavedSet | undefined {
  const entry = readPsnRecord(input);
  const binding = entry?.["binding"];
  return entry && isPsnTitle(binding) && "account" in binding && typeof binding.account === "string"
    ? { binding: binding as PsnBinding, data: entry["data"] } : undefined;
}

function readSavedLink(input: Record<string, unknown> | undefined): SavedLink | undefined {
  const primary = readSavedSet(input);
  if (input === undefined || primary === undefined) return undefined;
  const saved = input["additional"];
  const additional: SavedSet[] = [];
  const keys = new Set([psnTitleKey(primary.binding)]);
  if (Array.isArray(saved)) for (const raw of saved) {
    const entry = readSavedSet(raw);
    if (entry === undefined || entry.binding.account !== primary.binding.account
      || !canAddPsnTrophySet(primary.binding, entry.binding) || keys.has(psnTitleKey(entry.binding))) continue;
    keys.add(psnTitleKey(entry.binding));
    additional.push(entry);
  }
  const title = input["collectionTitle"];
  return { ...primary,
    ...(additional.length === 0 ? {} : { additional }),
    ...(typeof title === "string" && title.trim() ? { collectionTitle: title } : {}),
  };
}

export function canAddPsnTrophySet(primary: PsnTitle, title: PsnTitle): boolean {
  const platform = readPsnTrophyStyle(primary);
  return platform !== undefined && platform === readPsnTrophyStyle(title)
    && psnTitleKey(primary) !== psnTitleKey(title);
}

function projectLink(link: SavedLink): PsnProjection | undefined {
  return link.projection ??= projectPsnTrophyCollection([link, ...link.additional ?? []], link.collectionTitle ?? link.binding.title);
}

function saveLink(appId: number, viewer: string, { projection: _projection, ...link }: SavedLink): boolean {
  const key = bindingKey(appId, viewer);
  const text = JSON.stringify(link);
  return readDeckyStorageText(key) === text || writeDeckyStorageTextPreservingExisting(key, text);
}
const links = new Map<string, { text: string | undefined; link: SavedLink | undefined }>();

function readLink(appId: number, viewer: string): SavedLink | undefined {
  const key = bindingKey(appId, viewer);
  const text = readDeckyStorageText(key);
  let cached = links.get(key);
  if (cached?.text !== text) {
    const link = readSavedLink(readRecord(text));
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

export function readPsnBoundTitles(appId: number, viewer: string): readonly PsnBinding[] {
  const link = readLink(appId, viewer);
  return link === undefined ? [] : [link.binding, ...link.additional?.map(set => set.binding) ?? []];
}

export function readPsnLinkedShortcuts(viewer: string): ReadonlyMap<string, number> {
  type Overview = { readonly appid?: number };
  const appStore = (globalThis as { appStore?: { GetAllApps?(): Iterable<Overview>; allApps?: Iterable<Overview> } }).appStore;
  const shortcuts = new Map<string, number>();
  try {
    for (const app of appStore?.GetAllApps?.() ?? appStore?.allApps ?? []) {
      const { appid } = app;
      if (typeof appid !== "number" || !isNativeSteamShortcutOverview(app, appid)) continue;
      for (const binding of readPsnBoundTitles(appid, viewer)) {
        const key = psnTitleKey(binding);
        if (!shortcuts.has(key)) shortcuts.set(key, appid);
      }
    }
  } catch { /* Missing Steam library data leaves the rows read only. */ }
  return shortcuts;
}

export function readSavedPsnProgress(appId: number, viewer: string): PsnProjection | undefined {
  const saved = readLink(appId, viewer);
  if (saved === undefined) return undefined;
  return projectLink(saved);
}

type Failure = Exclude<PsnStatus, "ok" | "invalid-token"> | "save-failed";
type Result = PsnProjection | Failure;
type RemoteResult = Failure | { readonly projection: PsnProjection; readonly data: unknown; readonly cached?: boolean };
export const livePsnProgress = new WeakMap<object, PsnBinding>();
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
    tracePsnNativeDiagnostic("trophies", cached.pending ? "request-joined" : "cache-hit", { appId }, true);
    return cached.pending ? cached.request : cached.request.then(value =>
      typeof value === "string" ? value : { ...value, cached: true });
  }
  const account = readPsnAccount(viewer);
  if (account?.id !== binding.account) return Promise.resolve("disconnected");
  const load = async (): Promise<RemoteResult> => {
    const result = await request("trophies", viewer, { account: binding.account, npwr: binding.npwr, service: binding.service }, appId);
    if (remote.get(key)?.request === pending.request) reportAccountResult(viewer, account, result.status);
    const projectionStarted = Date.now();
    const projection = result.status === "ok" ? projectPsnTrophies(result.data, binding) : undefined;
    tracePsnNativeDiagnostic("trophies", projection === undefined ? "projection-failed" : "projected", {
      appId, count: projection?.model.nTotal, durationMs: Date.now() - projectionStarted,
    });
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

async function refreshPsnLink(
  appId: number, viewer: string, entryPoint: string, isCurrent: () => boolean, force = false,
): Promise<Result> {
  const link = readLink(appId, viewer);
  if (link === undefined || !isCurrent()) return "save-failed";
  const expected = readDeckyStorageText(bindingKey(appId, viewer));
  const current = () => isCurrent() && readPsnAccount(viewer)?.id === link.binding.account
    && readDeckyStorageText(bindingKey(appId, viewer)) === expected;
  const completed: SavedSet[] = [];
  let succeeded = false;
  let live = true;
  let failure: Failure = "unavailable";
  for (const set of [link, ...link.additional ?? []]) {
    if (!current()) return "save-failed";
    const result = await readRemote(appId, viewer, set.binding, entryPoint, force);
    if (typeof result === "string") {
      live = false;
      failure = result;
      completed.push({ binding: set.binding, data: set.data });
    } else {
      if (result.cached) live = false;
      succeeded = true;
      completed.push({ binding: set.binding, data: result.data });
    }
  }
  if (!current()) return "save-failed";
  if (!succeeded) return failure;
  const [primary, ...additional] = completed;
  if (primary === undefined) return "save-failed";
  const next = { ...link, ...primary, projection: undefined, ...(additional.length ? { additional } : {}) };
  const projection = projectLink(next);
  if (projection === undefined) return "unavailable";
  saveLink(appId, viewer, next);
  if (live) livePsnProgress.set(projection.model, primary.binding);
  return projection;
}

export async function loadPsnRunningProjection(appId: number, viewer: string, force = false): Promise<PsnProjection | undefined> {
  const result = await refreshPsnLink(appId, viewer, "steam-overlay", () => true, force);
  return typeof result === "string" ? readSavedPsnProgress(appId, viewer) : result;
}

export async function reloadPsnProgress(appId: number, viewer: string, isCurrent: () => boolean): Promise<Result> {
  const key = bindingKey(appId, viewer);
  const before = readDeckyStorageText(key);
  const result = await refreshPsnLink(appId, viewer, "native-game-page", isCurrent, true);
  if (typeof result !== "string" && before !== readDeckyStorageText(key)) listeners.forEach(listener => listener(appId, true));
  return result;
}

export async function savePsnBinding(shortcut: PsnShortcut, title: PsnTitle, isCurrent: () => boolean, append = false): Promise<Result> {
  const { appId, viewer } = shortcut;
  const started = Date.now();
  const validTitle = isPsnTitle(title);
  const platform = validTitle ? title.selectedPlatform ?? (title.platforms.length === 1 ? title.platforms[0] : undefined) : undefined;
  const report = (outcome: string, count?: number) => tracePsnNativeDiagnostic("link-save", outcome, {
    appId, count, durationMs: Date.now() - started, platform: platform === "PS3" || platform === "PS4" || platform === "PS5" ? platform : undefined,
  });
  report("start");
  const account = readPsnAccount(viewer);
  const staleContext = !isCurrent() ? "context-changed" : account === undefined ? "disconnected" : !validTitle ? "invalid-title" : undefined;
  if (staleContext !== undefined || account === undefined) {
    report(staleContext ?? "disconnected");
    return "save-failed";
  }
  const binding: PsnBinding = { ...title, account: account.id };
  const previous = append ? readLink(appId, viewer) : undefined;
  if (append && (previous === undefined || !canAddPsnTrophySet(previous.binding, binding)
    || previous.additional?.some(set => psnTitleKey(set.binding) === psnTitleKey(binding)))) return "save-failed";
  const expected = readDeckyStorageText(bindingKey(appId, viewer));
  const result = await readRemote(appId, viewer, binding, "native-game-page", true);
  if (typeof result === "string") {
    report(result);
    return result;
  }
  if (!isCurrent() || readPsnAccount(viewer)?.id !== account.id || expected !== readDeckyStorageText(bindingKey(appId, viewer))) {
    report("context-changed");
    return "save-failed";
  }
  const set = { binding, data: result.data };
  const next = previous === undefined ? set : { ...previous, projection: undefined, collectionTitle: shortcut.title,
    additional: [...previous.additional ?? [], set] };
  const projection = projectLink(next);
  if (projection === undefined || !saveLink(appId, viewer, next)) {
    report("storage-error");
    return "save-failed";
  }
  report("saved", projection.model.nTotal);
  removeDeckyStorageTextPreservingExisting(`ac-psray-binding-v1:${viewer}:${appId}`);
  removeDeckyStorageTextPreservingExisting(`ac-psray-trophies-v1:${viewer}:${appId}`);
  listeners.forEach(listener => listener(appId, false));
  return projection;
}

export function setPsnBindingPlatform(
  { appId, viewer }: PsnShortcut, expected: PsnBinding, selectedPlatform: string, isCurrent: () => boolean,
): PsnBinding | undefined {
  if (!isCurrent()) return undefined;
  const saved = readLink(appId, viewer);
  if (saved === undefined || identity(saved.binding) !== identity(expected)
    || !getPsnTitleLinkPlatforms(saved.binding).includes(selectedPlatform)) return undefined;
  if (saved.binding.selectedPlatform === selectedPlatform) return saved.binding;
  const binding = { ...saved.binding, selectedPlatform };
  if (saved.additional?.some(set => !canAddPsnTrophySet(binding, set.binding))
    || !saveLink(appId, viewer, { ...saved, binding })) return undefined;
  listeners.forEach(listener => listener(appId, false));
  return binding;
}

export function removePsnTrophySet({ appId, viewer }: PsnShortcut, setKey: string): boolean {
  const link = readLink(appId, viewer);
  if (link?.additional === undefined) return false;
  const sets = [link, ...link.additional].filter(set => psnTitleKey(set.binding) !== setKey);
  const [primary, ...additional] = sets;
  if (primary === undefined || sets.length === link.additional.length + 1
    || !saveLink(appId, viewer, { binding: primary.binding, data: primary.data,
      ...(additional.length ? { additional, ...(link.collectionTitle === undefined ? {} : { collectionTitle: link.collectionTitle }) } : {}) })) return false;
  listeners.forEach(listener => listener(appId, false));
  return true;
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
  const target = entry;
  target.pending = true;
  void refreshPsnLink(appId, viewer, "native-game-page", scope.isCurrent, scope.reload).then(result => {
    target.pending = false;
    target.retryAfter = Date.now() + psnRefreshIntervalMs;
    if (typeof result === "string" || target !== active || !scope.isCurrent()) return;
    if (target.projection !== result && JSON.stringify(target.projection) !== JSON.stringify(result)) {
      target.projection = result;
      notifyPsnLibrary();
      onReady(result);
    }
  });
}

export async function fetchEmulatorRates(viewer: string, account: string, id: string): Promise<unknown> {
  const session = accounts.get(viewer);
  const profile = readPsnAccount(viewer);
  if (profile?.id !== account || !isPsnTitleId(id) || psnNeedsReconnect(viewer)) return;
  const response = await request("trophies", viewer, { account, npwr: id, service: "trophy" });
  if (session !== accounts.get(viewer) || readPsnAccount(viewer)?.id !== account || psnNeedsReconnect(viewer)) return;
  reportAccountResult(viewer, profile, response.status);
  if (response.status === "ok") return readPsnRecord(response.data)?.["earned"];
}
