import {
  isXboxNetworkTitleId, parseXboxNetworkAccount, parseXboxNetworkTitle, readXboxNetworkRecord,
  type XboxNetworkAccount, type XboxNetworkTitle,
} from "../../../../providers/xbox-network/model";
import { providerRequestOutcome, recordSupportDiagnostic } from "../../decky-support-diagnostics";
import { callDeckyBackendMethod } from "../../decky-backend-bridge";
import { isNativeSteamShortcutOverview } from "../../decky-native-steam-achievement-contract";
import { readNativeSteamLocale } from "../../native-localization";
import {
  readDeckyStorageText, removeDeckyStorageTextPreservingExisting, removeDeckyStorageTextsByPrefix,
  writeDeckyStorageTextPreservingExisting,
} from "../../storage";
import { projectXboxNetworkAchievements, type XboxNetworkProjection } from "./projection";

export { xboxNetworkQueryAdapter } from "./projection";
export type { XboxNetworkAccount, XboxNetworkTitle } from "../../../../providers/xbox-network/model";
export type { XboxNetworkProjection } from "./projection";

export const xboxNetworkRefreshIntervalMs = 60_000;

const statuses = ["ok", "disconnected", "reconnect", "invalid-key", "cancelled", "rate-limited",
  "forbidden", "unavailable", "not-found", "invalid-request", "invalid-response", "save-failed"] as const;
export type XboxNetworkStatus = typeof statuses[number];
type XboxNetworkFailure = Exclude<XboxNetworkStatus, "ok">;

export interface XboxNetworkShortcut {
  readonly appId: number;
  readonly viewer: string;
  readonly title: string;
}

export interface XboxNetworkBinding extends XboxNetworkTitle {
  readonly account: string;
}

export interface XboxNetworkHistory {
  readonly titles: readonly XboxNetworkTitle[];
  readonly nextCursor?: string;
}

interface BackendResult extends Record<string, unknown> {
  readonly status: XboxNetworkStatus;
}

function isViewer(viewer: string): boolean {
  return /^[1-9]\d{16}$/u.test(viewer);
}

async function request(action: string, viewer: string, fields: Record<string, unknown> = {}): Promise<BackendResult> {
  if (!isViewer(viewer)) return { status: "invalid-request" };
  const started = Date.now();
  const operation = action === "connect" || action === "disconnect" ? "sign-in" :
    action === "search" ? "title-search" : "provider-sync";
  const report = (status: XboxNetworkStatus): void => {
    const sync = action !== "status" && action !== "search" && action !== "disconnect";
    recordSupportDiagnostic({ provider: "xbox-network", operation, outcome: providerRequestOutcome(status), step: action, detail: status,
      durationMs: Date.now() - started }, sync);
  };
  try {
    const response = readXboxNetworkRecord(await callDeckyBackendMethod<unknown>("xbox_network", {
      action, viewer, language: readNativeSteamLocale(), ...fields,
    }));
    const status = statuses.find(value => value === response?.["status"]);
    if (response !== undefined && status !== undefined) {
      report(status);
      return { ...response, status };
    }
  } catch { /* Offline views use the latest saved data. */ }
  report("unavailable");
  return { status: "unavailable" };
}

const accountKey = (viewer: string) => `ac-xbox-network-account-v1:${viewer}`;
const bindingPrefix = (viewer: string) => `ac-xbox-network-link-v1:${viewer}:`;
const bindingKey = (appId: number, viewer: string) => `${bindingPrefix(viewer)}${appId}`;

const profiles = new Map<string, XboxNetworkAccount | undefined>();
const reconnect = new Set<string>();
const sessionRevisions = new Map<string, number>();
const accountListeners = new Set<(viewer: string, identityChanged: boolean, reauthenticated: boolean) => void>();

function readStoredJson(text: string | undefined): unknown {
  try { return text === undefined ? undefined : JSON.parse(text); }
  catch { return undefined; }
}

function sessionRevision(viewer: string): number {
  return sessionRevisions.get(viewer) ?? 0;
}

function invalidateSessionOperations(viewer: string): number {
  const next = sessionRevision(viewer) + 1;
  sessionRevisions.set(viewer, next);
  return next;
}

export function readXboxNetworkAccount(viewer: string): XboxNetworkAccount | undefined {
  if (!isViewer(viewer)) return undefined;
  if (!profiles.has(viewer)) {
    profiles.set(viewer, parseXboxNetworkAccount(readStoredJson(readDeckyStorageText(accountKey(viewer)))));
  }
  return profiles.get(viewer);
}

export function xboxNetworkNeedsReconnect(viewer: string): boolean {
  return reconnect.has(viewer);
}

export function subscribeXboxNetworkAccount(listener: (viewer: string, identityChanged: boolean, reauthenticated: boolean) => void): () => void {
  accountListeners.add(listener);
  return () => { accountListeners.delete(listener); };
}

function updateAccount(viewer: string, account: XboxNetworkAccount | undefined, needsReconnect: boolean, reauthenticated = false): void {
  const previous = readXboxNetworkAccount(viewer);
  const identityChanged = previous?.id !== account?.id;
  const changed = identityChanged || previous?.gamertag !== account?.gamertag
    || previous?.gamerscore !== account?.gamerscore || previous?.avatarUrl !== account?.avatarUrl;
  if (!changed && reconnect.has(viewer) === needsReconnect && !reauthenticated) return;
  if (needsReconnect) reconnect.add(viewer);
  else reconnect.delete(viewer);
  if (changed) {
    profiles.set(viewer, account);
    if (account) writeDeckyStorageTextPreservingExisting(accountKey(viewer), JSON.stringify(account));
    else removeDeckyStorageTextPreservingExisting(accountKey(viewer));
  }
  if (identityChanged || reauthenticated) {
    if (previous !== undefined && identityChanged) {
      clearBindings(viewer);
      removeDeckyStorageTextPreservingExisting(profileHistoryKey(viewer));
      removeDeckyStorageTextPreservingExisting(hiddenTitlesKey(viewer, previous.id));
    }
    clearRemote(viewer);
    if (active?.scope.viewer === viewer) {
      if (identityChanged || account === undefined) clearXboxNetworkLibrary();
      else active.retryAfter = 0;
    }
  }
  accountListeners.forEach(listener => listener(viewer, identityChanged, account !== undefined && reauthenticated));
}

async function loadAccount(viewer: string, action: "status" | "refresh"): Promise<XboxNetworkStatus> {
  const revision = sessionRevision(viewer);
  const previous = readXboxNetworkAccount(viewer);
  if (action === "refresh" && previous === undefined) return "disconnected";
  const response = await request(action, viewer, action === "refresh" ? { account: previous?.id } : {});
  if (revision !== sessionRevision(viewer)) return "cancelled";
  if (action === "refresh" && readXboxNetworkAccount(viewer)?.id !== previous?.id) return "cancelled";
  if (response.status === "disconnected") updateAccount(viewer, undefined, false);
  if (response.status === "ok" || response.status === "reconnect") {
    const returnedAccount = parseXboxNetworkAccount(response["account"]);
    if (response.status === "ok" && (returnedAccount === undefined || action === "refresh" && returnedAccount.id !== previous?.id)) {
      return "invalid-response";
    }
    const account = returnedAccount ?? readXboxNetworkAccount(viewer);
    updateAccount(viewer, account, response.status === "reconnect");
  }
  return response.status;
}

export function loadXboxNetworkAccountStatus(viewer: string): Promise<XboxNetworkStatus> {
  return loadAccount(viewer, "status");
}

export function refreshXboxNetworkAccount(viewer: string): Promise<XboxNetworkStatus> {
  return loadAccount(viewer, "refresh");
}

export async function disconnectXboxNetworkAccount(viewer: string): Promise<boolean> {
  const revision = invalidateSessionOperations(viewer);
  const response = await request("disconnect", viewer);
  if (revision !== sessionRevision(viewer) || response.status !== "disconnected") return false;
  clearBindings(viewer);
  updateAccount(viewer, undefined, false, true);
  return true;
}

export async function connectXboxNetworkAccount(viewer: string, input: string): Promise<XboxNetworkStatus> {
  const apiKey = input.trim();
  if (!/^[!-~]{1,1024}$/u.test(apiKey)) return "invalid-key";
  const revision = invalidateSessionOperations(viewer);
  const response = await request("connect", viewer, { apiKey });
  if (revision !== sessionRevision(viewer)) return "cancelled";
  if (response.status !== "ok") return response.status;
  const account = parseXboxNetworkAccount(response["account"]);
  if (account === undefined) return "invalid-response";
  updateAccount(viewer, account, false, true);
  return "ok";
}

function reportRemoteStatus(viewer: string, account: string, revision: number, status: XboxNetworkStatus): void {
  const current = readXboxNetworkAccount(viewer);
  if (current?.id !== account || sessionRevision(viewer) !== revision) return;
  if (status === "disconnected") updateAccount(viewer, undefined, false);
  else if (status === "ok" || status === "reconnect") updateAccount(viewer, current, status === "reconnect");
}

function parseTitles(input: unknown, maximum = 1_024): readonly XboxNetworkTitle[] | undefined {
  return Array.isArray(input) && input.length <= maximum
    ? input.flatMap(title => parseXboxNetworkTitle(title) ?? []) : undefined;
}

export async function searchXboxNetworkTitles(shortcut: XboxNetworkShortcut, query: string): Promise<readonly XboxNetworkTitle[] | XboxNetworkFailure> {
  const { viewer } = shortcut;
  const account = readXboxNetworkAccount(viewer);
  if (account === undefined) return "disconnected";
  const title = query.trim();
  if (!title || title.length > 512) return "invalid-request";
  const revision = sessionRevision(viewer);
  const response = await request("search", viewer, { account: account.id, query: title,
    ...(isXboxNetworkTitleId(title) ? { titleId: title } : {}),
  });
  if (revision !== sessionRevision(viewer) || readXboxNetworkAccount(viewer)?.id !== account.id) return "cancelled";
  reportRemoteStatus(viewer, account.id, revision, response.status);
  if (response.status !== "ok") return response.status;
  return parseTitles(response["titles"]) ?? "invalid-response";
}

export async function loadXboxNetworkHistory(viewer: string, cursor?: string, limit?: number): Promise<XboxNetworkHistory | XboxNetworkFailure> {
  const account = readXboxNetworkAccount(viewer);
  if (account === undefined) return "disconnected";
  const revision = sessionRevision(viewer);
  const response = await request("history", viewer, { account: account.id, ...(cursor === undefined ? {} : { cursor }),
    ...(limit === undefined ? {} : { limit }),
  });
  if (revision !== sessionRevision(viewer) || readXboxNetworkAccount(viewer)?.id !== account.id) return "cancelled";
  reportRemoteStatus(viewer, account.id, revision, response.status);
  if (response.status !== "ok") return response.status;
  const titles = parseTitles(response["titles"]);
  const nextCursor = response["nextCursor"];
  if (titles === undefined) return "invalid-response";
  return { titles, ...(typeof nextCursor === "string" && nextCursor ? { nextCursor } : {}) };
}

const profileTitleLimit = 10_000;
const profileHistoryKey = (viewer: string) => `ac-xbox-network-history-v1:${viewer}`;

export function readSavedXboxNetworkTitles(viewer: string): readonly XboxNetworkTitle[] | undefined {
  const account = readXboxNetworkAccount(viewer);
  if (account === undefined) return undefined;
  const stored = readXboxNetworkRecord(readStoredJson(readDeckyStorageText(profileHistoryKey(viewer))));
  return stored?.["account"] === account.id ? parseTitles(stored["titles"], profileTitleLimit) : undefined;
}

export async function refreshXboxNetworkTitles(viewer: string, force: boolean): Promise<readonly XboxNetworkTitle[] | XboxNetworkFailure> {
  const account = readXboxNetworkAccount(viewer);
  if (account === undefined) return "disconnected";
  const revision = sessionRevision(viewer);
  const { status, titles: input } = await request("library", viewer, { account: account.id, force });
  if (revision !== sessionRevision(viewer) || readXboxNetworkAccount(viewer)?.id !== account.id) return "cancelled";
  reportRemoteStatus(viewer, account.id, revision, status);
  if (status !== "ok") return status;
  const titles = parseTitles(input, profileTitleLimit);
  if (titles === undefined) return "invalid-response";
  writeDeckyStorageTextPreservingExisting(profileHistoryKey(viewer), JSON.stringify({ account: account.id, titles }));
  return titles;
}

const hiddenTitlesKey = (viewer: string, account: string) => `ac-xbox-network-hidden-v1:${viewer}:${account}`;

export function readHiddenXboxNetworkTitles(viewer: string): readonly Pick<XboxNetworkTitle, "id" | "title">[] {
  const account = readXboxNetworkAccount(viewer);
  const saved = account && readStoredJson(readDeckyStorageText(hiddenTitlesKey(viewer, account.id)));
  if (!Array.isArray(saved) || saved.length > profileTitleLimit) return [];
  return saved.flatMap(row => isXboxNetworkTitleId(row?.id) && typeof row.title === "string" && row.title.length <= 512
    ? [{ id: row.id, title: row.title }] : []);
}

export function setXboxNetworkTitleHidden(viewer: string, title: Pick<XboxNetworkTitle, "id" | "title">, hide: boolean): boolean {
  const account = readXboxNetworkAccount(viewer);
  if (account === undefined || !isXboxNetworkTitleId(title.id)) return false;
  const next = readHiddenXboxNetworkTitles(viewer).filter(row => row.id !== title.id);
  if (hide) next.push({ id: title.id, title: title.title });
  return next.length <= profileTitleLimit
    && writeDeckyStorageTextPreservingExisting(hiddenTitlesKey(viewer, account.id), JSON.stringify(next));
}

export function readXboxNetworkLinkedShortcuts(viewer: string): ReadonlyMap<string, number> {
  type Overview = { readonly appid?: number };
  const appStore = (globalThis as { appStore?: { GetAllApps?(): Iterable<Overview>; allApps?: Iterable<Overview> } }).appStore;
  const shortcuts = new Map<string, number>();
  try {
    for (const app of appStore?.GetAllApps?.() ?? appStore?.allApps ?? []) {
      const { appid } = app;
      if (typeof appid !== "number" || !isNativeSteamShortcutOverview(app, appid)) continue;
      const binding = readXboxNetworkBinding(appid, viewer);
      if (binding !== undefined && !shortcuts.has(binding.id)) shortcuts.set(binding.id, appid);
    }
  } catch { /* Missing Steam library data leaves the rows read only. */ }
  return shortcuts;
}

interface SavedLink {
  readonly binding: XboxNetworkBinding;
  readonly data: unknown;
  projection?: XboxNetworkProjection | undefined;
}

type LinkResult = XboxNetworkProjection | XboxNetworkFailure;
type RemoteResult = { readonly projection: XboxNetworkProjection; readonly data: unknown } | XboxNetworkFailure;
export const liveXboxNetworkProgress = new WeakMap<object, XboxNetworkBinding>();
interface RemoteEntry {
  readonly viewer: string;
  readonly result: Promise<RemoteResult>;
  until: number;
  pending: boolean;
  failure?: XboxNetworkFailure;
}

const links = new Map<string, { readonly text: string; readonly locale: string; readonly value?: SavedLink }>();
const linkOperations = new Map<string, symbol>();
const remote = new Map<string, RemoteEntry>();
const bindingListeners = new Set<(appId: number, progressOnly: boolean) => void>();

function clearBindings(viewer: string): void {
  const prefix = bindingPrefix(viewer);
  removeDeckyStorageTextsByPrefix(prefix);
  links.forEach((_, key) => { if (key.startsWith(prefix)) links.delete(key); });
  linkOperations.forEach((_, key) => { if (key.startsWith(prefix)) linkOperations.delete(key); });
}

function readLink(appId: number, viewer: string): SavedLink | undefined {
  const account = readXboxNetworkAccount(viewer);
  if (account === undefined) return undefined;
  const key = bindingKey(appId, viewer);
  const text = readDeckyStorageText(key);
  if (text === undefined) return undefined;
  const locale = readNativeSteamLocale();
  let cached = links.get(key);
  if (cached?.text !== text || cached.locale !== locale) {
    const stored = readXboxNetworkRecord(readStoredJson(text));
    const binding = readXboxNetworkRecord(stored?.["binding"]);
    const title = parseXboxNetworkTitle(binding);
    const value = stored !== undefined && title !== undefined && binding?.["account"] === account.id
      ? { binding: { ...title, account: account.id }, data: stored["data"] } : undefined;
    cached = { text, locale, ...(value === undefined ? {} : { value }) };
    if (links.size >= 24) links.clear();
    links.set(key, cached);
  }
  return cached.value?.binding.account === account.id ? cached.value : undefined;
}

export function readXboxNetworkBinding(appId: number, viewer: string): XboxNetworkBinding | undefined {
  return readLink(appId, viewer)?.binding;
}

export function readSavedXboxNetworkProgress(appId: number, viewer: string): XboxNetworkProjection | undefined {
  const link = readLink(appId, viewer);
  if (link === undefined) return undefined;
  return link.projection ??= projectXboxNetworkAchievements(link.data, link.binding);
}

export function subscribeXboxNetworkBinding(listener: (appId: number, progressOnly: boolean) => void): () => void {
  bindingListeners.add(listener);
  return () => { bindingListeners.delete(listener); };
}

function notifyBindingChanged(appId: number, viewer: string, progressOnly: boolean): void {
  if (!progressOnly && active?.scope.appId === appId && active.scope.viewer === viewer) clearXboxNetworkLibrary();
  bindingListeners.forEach(listener => listener(appId, progressOnly));
}

function clearRemote(viewer: string): void {
  remote.forEach((entry, key) => { if (entry.viewer === viewer) remote.delete(key); });
}

export function retryXboxNetworkOnReconnect(): void {
  remote.forEach((entry, key) => {
    if (entry.failure !== undefined && entry.failure !== "rate-limited") remote.delete(key);
  });
}

function readRemote(viewer: string, binding: XboxNetworkBinding, force = false): Promise<RemoteResult> {
  if (readXboxNetworkAccount(viewer)?.id !== binding.account) return Promise.resolve("disconnected");
  const revision = sessionRevision(viewer);
  const key = JSON.stringify([viewer, revision, binding.account, binding.id, binding.legacy, readNativeSteamLocale()]);
  const now = Date.now();
  const previous = remote.get(key);
  if (previous?.pending) return previous.result;
  if (previous !== undefined && previous.until > now && (!force || previous.failure === "rate-limited")) {
    return previous.result.then(value => {
      if (typeof value !== "string") liveXboxNetworkProgress.delete(value.projection.model);
      return value;
    });
  }

  const result = request("achievements", viewer, { account: binding.account, titleId: binding.id, legacy: binding.legacy })
    .then((response): RemoteResult => {
      if (sessionRevision(viewer) !== revision || readXboxNetworkAccount(viewer)?.id !== binding.account
        || remote.get(key)?.result !== result) return "cancelled";
      reportRemoteStatus(viewer, binding.account, revision, response.status);
      if (response.status !== "ok") return response.status;
      const projection = projectXboxNetworkAchievements(response["data"], binding);
      if (projection) liveXboxNetworkProgress.set(projection.model, binding);
      return projection === undefined ? "invalid-response" : { projection, data: response["data"] };
    });
  const entry: RemoteEntry = { viewer, result, until: 0, pending: true };
  if (remote.size >= 24) {
    const expired = Array.from(remote.entries()).find(([, candidate]) => !candidate.pending && candidate.until <= now)
      ?? Array.from(remote.entries()).find(([, candidate]) => !candidate.pending);
    if (expired !== undefined) remote.delete(expired[0]);
  }
  remote.set(key, entry);
  void result.then(value => {
    entry.pending = false;
    entry.until = Date.now() + (value === "rate-limited" ? 5 * 60_000 : xboxNetworkRefreshIntervalMs);
    if (typeof value === "string") entry.failure = value;
  });
  return result;
}

function isBound(appId: number, viewer: string, binding: XboxNetworkBinding): boolean {
  const current = readXboxNetworkBinding(appId, viewer);
  return current?.id === binding.id && current.account === binding.account && current.legacy === binding.legacy;
}

function persistProgress(appId: number, viewer: string, binding: XboxNetworkBinding, data: unknown): boolean {
  if (!isBound(appId, viewer, binding)) return false;
  const key = bindingKey(appId, viewer);
  const text = JSON.stringify({ binding, data });
  return readDeckyStorageText(key) !== text && writeDeckyStorageTextPreservingExisting(key, text);
}

export async function linkXboxNetworkTitle(shortcut: XboxNetworkShortcut, input: XboxNetworkTitle, isCurrent: () => boolean): Promise<LinkResult> {
  const { appId, viewer } = shortcut;
  const account = readXboxNetworkAccount(viewer);
  const title = parseXboxNetworkTitle(input);
  if (!Number.isSafeInteger(appId) || appId < 0x8000_0000 || appId > 0xFFFF_FFFF || !isCurrent()
    || account === undefined || title === undefined) return "save-failed";
  const binding: XboxNetworkBinding = { ...title, account: account.id };
  const key = bindingKey(appId, viewer);
  const operation = Symbol();
  linkOperations.set(key, operation);
  const revision = sessionRevision(viewer);
  try {
    const result = await readRemote(viewer, binding, true);
    if (!isCurrent() || readXboxNetworkAccount(viewer)?.id !== account.id || linkOperations.get(key) !== operation
      || revision !== sessionRevision(viewer)) return "save-failed";
    if (typeof result === "string") return result;
    if (!writeDeckyStorageTextPreservingExisting(key, JSON.stringify({ binding, data: result.data }))) return "save-failed";
    notifyBindingChanged(appId, viewer, false);
    return result.projection;
  } finally {
    if (linkOperations.get(key) === operation) linkOperations.delete(key);
  }
}

export function unlinkXboxNetworkTitle({ appId, viewer }: XboxNetworkShortcut): boolean {
  const key = bindingKey(appId, viewer);
  linkOperations.delete(key);
  if (!removeDeckyStorageTextPreservingExisting(key)) return false;
  links.delete(key);
  notifyBindingChanged(appId, viewer, false);
  return true;
}

export async function refreshXboxNetworkBinding(appId: number, viewer: string, isCurrent: () => boolean): Promise<LinkResult> {
  const binding = readXboxNetworkBinding(appId, viewer);
  if (binding === undefined || !isCurrent()) return "save-failed";
  const result = await readRemote(viewer, binding, true);
  if (!isCurrent() || !isBound(appId, viewer, binding)) return "save-failed";
  if (typeof result === "string") return result;
  if (persistProgress(appId, viewer, binding, result.data)) notifyBindingChanged(appId, viewer, true);
  return result.projection;
}

export async function loadXboxNetworkRunningProjection(appId: number, viewer: string, force = false): Promise<XboxNetworkProjection | undefined> {
  const binding = readXboxNetworkBinding(appId, viewer);
  if (binding === undefined) return undefined;
  const result = await readRemote(viewer, binding, force);
  if (!isBound(appId, viewer, binding)) return undefined;
  if (typeof result === "string") return readSavedXboxNetworkProgress(appId, viewer);
  persistProgress(appId, viewer, binding, result.data);
  return result.projection;
}

interface LibraryScope extends Pick<XboxNetworkShortcut, "appId" | "viewer"> {
  readonly identity: string;
  readonly isCurrent: () => boolean;
  readonly reload?: boolean;
}

interface ActiveLibrary {
  readonly scope: LibraryScope;
  projection: XboxNetworkProjection | undefined;
  pending: boolean;
  retryAfter: number;
}

let active: ActiveLibrary | undefined;
const libraryListeners = new Set<() => void>();
let queued = false;

function notifyLibrary(): void {
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    libraryListeners.forEach(listener => listener());
  });
}

export function subscribeXboxNetworkLibrary(listener: () => void): () => void {
  libraryListeners.add(listener);
  return () => { libraryListeners.delete(listener); };
}

export function clearXboxNetworkLibrary(): void {
  if (active === undefined) return;
  active = undefined;
  notifyLibrary();
}

export function readXboxNetworkLibrary(appId: number): XboxNetworkProjection | undefined {
  return active?.scope.appId === appId && active.scope.isCurrent() ? active.projection : undefined;
}

export function loadXboxNetworkLibrary(scope: LibraryScope, onReady: (projection: XboxNetworkProjection) => void): void {
  const { appId, viewer } = scope;
  const binding = readXboxNetworkBinding(appId, viewer);
  if (binding === undefined || !scope.isCurrent()) return;
  let entry = active;
  if (entry?.scope.appId !== appId || entry.scope.viewer !== viewer || entry.scope.identity !== scope.identity || !entry.scope.isCurrent()) {
    const projection = readSavedXboxNetworkProgress(appId, viewer);
    const next = { scope, projection, pending: false, retryAfter: 0 };
    entry = active = next;
    notifyLibrary();
    if (projection !== undefined) queueMicrotask(() => { if (next === active && scope.isCurrent()) onReady(projection); });
  }
  if (entry.pending || (!scope.reload && entry.retryAfter > Date.now())) return;
  const target = entry;
  target.pending = true;
  void readRemote(viewer, binding, scope.reload).then(result => {
    target.pending = false;
    target.retryAfter = Date.now() + xboxNetworkRefreshIntervalMs;
    if (typeof result === "string" || !isBound(appId, viewer, binding)) return;
    persistProgress(appId, viewer, binding, result.data);
    if (target !== active || !scope.isCurrent() || JSON.stringify(target.projection) === JSON.stringify(result.projection)) return;
    target.projection = result.projection;
    notifyLibrary();
    onReady(result.projection);
  });
}

export async function fetchEmulatorRates(viewer: string, account: string, id: string): Promise<unknown> {
  if (readXboxNetworkAccount(viewer)?.id !== account) return;
  if (!isXboxNetworkTitleId(id)) return;
  const revision = sessionRevision(viewer);
  const response = await request("achievements", viewer, { account, titleId: id, legacy: true, ratesOnly: true });
  reportRemoteStatus(viewer, account, revision, response.status);
  if (revision !== sessionRevision(viewer)) return;
  if (response.status === "ok") return readXboxNetworkRecord(response["data"])?.["achievements"];
}
