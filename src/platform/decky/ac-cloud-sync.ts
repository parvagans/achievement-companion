import { lifetimeMilestoneStats } from "@core/ac-milestone-model";
import { milestonePage, readCloudMilestones, type MilestoneCursor } from "./ac-cloud-milestone-history";
import { cloudScoreChanged } from "./ac-cloud-score-refresh";
import { cloudEvidence, type CloudEvidence, type HistoryRow } from "./ac-cloud-evidence";
import { cloudHistoryHash, cloudOwnerKey, historyDigest, historyId, openLedger, viewerRange } from "./ac-history-db";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { callDeckyBackendMethod } from "./decky-backend-bridge";

type ImportProgress = { startedAt: number; after: string; eligible: number; complete: boolean };
type EvidenceReview = { after: number; through: number; complete: boolean; catalog?: 1 | 2 };
// This switch covers backup, comparisons and weekly standings together.
const noticeVersion = 4;
type CloudState = {
  viewer: string; enabled: boolean; since: number; cursor: number; lastSync?: number; idleSince?: number; importing?: ImportProgress;
  evidenceReview?: EvidenceReview; milestoneCursor?: MilestoneCursor; lifetimeSummary?: string;
  notice?: number; pendingPause?: boolean; reviewConsent?: boolean;
};
type IntegrityRow = { id: string; legacy: boolean; digest: string };
type Unlock = { identity: string[]; earnedAt: number };
type ScoringUnlock = Unlock & { evidence?: CloudEvidence };
type RemoteUnlock = Unlock & { sequence: number };
type Outbox = Unlock & { viewer: string; key: string; steamAppId?: number };
type BackendResult = {
  ok: boolean; connected?: boolean; disconnected?: boolean; signInUrl?: string;
  access?: "off" | "import" | "sync"; version?: number; consentRequired?: boolean; revoked?: boolean;
  unlocks?: RemoteUnlock[]; cursor?: number; hasMore?: boolean; confirmed?: boolean; retry?: boolean; updated?: boolean; milestonesApplied?: boolean; summaryApplied?: boolean;
};

const calls = new Map<string, Promise<unknown>>();
let scheduleCloudUpload: ((viewer: string) => void) | undefined;

export function scheduleAcMilestoneSync(viewer: string) {
  scheduleCloudUpload?.(viewer);
}
const accessListeners = new Set<(viewer: string) => void>();
export function subscribeCloudAccess(listener: (viewer: string) => void) {
  accessListeners.add(listener);
  return () => { accessListeners.delete(listener); };
}
const fallback = (viewer: string): CloudState => ({ viewer, enabled: false, since: 0, cursor: 0 });
const backend = (action: string, viewer: string, payload: object = {}) =>
  callDeckyBackendMethod<BackendResult>("ac_cloud_request", action, viewer, payload);

function result<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function committed(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("Cloud transaction aborted"));
  });
}

function serialize<T>(viewer: string, run: () => Promise<T>) {
  const operation = (calls.get(viewer) ?? Promise.resolve()).catch(() => undefined).then(run);
  calls.set(viewer, operation);
  const cleanup = () => { if (calls.get(viewer) === operation) calls.delete(viewer); };
  void operation.then(cleanup, cleanup);
  return operation;
}

function cloudUnlock(id: string, provider: string, earnedAt: number): Unlock | undefined {
  if (!/^[a-zA-Z0-9_.:-]{1,128}$/.test(provider) || !Number.isSafeInteger(earnedAt) || earnedAt <= 0) return;
  const key = cloudHistoryHash(id);
  return { earnedAt, identity: [provider, key, "base", "default", "unlock"] };
}

function validPrivateUnlock(row: Unlock) {
  if (!Array.isArray(row?.identity) || row.identity.length !== 5) return false;
  const [provider, hash, group, mode, action] = row.identity;
  return typeof provider === "string" && /^[a-zA-Z0-9_.:-]{1,128}$/.test(provider)
    && typeof hash === "string" && /^[a-f0-9]{64}$/.test(hash) && group === "base" && mode === "default" && action === "unlock"
    && Number.isSafeInteger(row.earnedAt) && row.earnedAt > 0;
}

export function queueAcCloudUnlock(tx: IDBTransaction, viewer: string, id: string, provider: string, earnedAt: number, steamAppId?: number) {
  const snapshot = cloudUnlock(id, provider, earnedAt);
  if (!snapshot) return;
  const settings = tx.objectStore("ac_cloud_state").get(viewer);
  settings.onsuccess = () => {
    const state = settings.result as CloudState | undefined;
    if (!state?.enabled || state.notice !== noticeVersion || earnedAt < state.since) return;
    const entry: Outbox = { viewer, key: snapshot.identity[1]!, ...snapshot, ...(steamAppId && { steamAppId }) };
    const queued = tx.objectStore("ac_cloud_outbox").add(entry);
    const schedule = scheduleCloudUpload;
    if (schedule) queued.onsuccess = () => {
      tx.addEventListener("complete", () => schedule(viewer), { once: true });
    };
    queued.onerror = event => {
      // The confirmed local unlock stays valid if its cloud identity is already pending.
      if ((event.target as IDBRequest).error?.name === "ConstraintError") {
        event.preventDefault();
        event.stopPropagation();
      }
    };
  };
}

// A one-time import or an older, private-only sync grant cannot publish comparisons.
export async function comparisonSyncEnabled(viewer: string) {
  const db = await openLedger();
  try {
    const tx = db.transaction("ac_cloud_state");
    const state = await result(tx.objectStore("ac_cloud_state").get(viewer)) as CloudState | undefined;
    return !!state?.enabled && !state.pendingPause && state.notice === noticeVersion;
  } finally { db.close(); }
}

export async function readAcCloud(viewer: string) {
  const db = await openLedger();
  try {
    const tx = db.transaction(["ac_cloud_state", "ac_cloud_outbox", "ac_cloud_unlocks"]);
    const range = viewerRange(viewer);
    const [state, pending, synced] = await Promise.all([
      result(tx.objectStore("ac_cloud_state").get(viewer)) as Promise<CloudState | undefined>,
      result(tx.objectStore("ac_cloud_outbox").count(range)),
      result(tx.objectStore("ac_cloud_unlocks").count(range)),
    ]);
    return { ...(state ?? fallback(viewer)), pending, synced };
  } finally { db.close(); }
}

function beginImport(startedAt: number): ImportProgress {
  return { startedAt, after: "", eligible: 0, complete: false };
}

// Only an explicit opt-in starts a history scan. A status check, sign-in or plugin
// upgrade must never broaden an earlier pilot user's new-unlocks-only consent.
async function changeAcCloud(viewer: string, enabled: boolean, pendingPause = false, reviewConsent = false) {
  const db = await openLedger();
  try {
    const tx = db.transaction(["ac_cloud_state", "ac_cloud_outbox"], "readwrite");
    const complete = committed(tx);
    const store = tx.objectStore("ac_cloud_state");
    const current = store.get(viewer);
    current.onsuccess = () => {
      const state: CloudState = current.result ?? fallback(viewer);
      if (enabled) {
        if (state.enabled && state.notice === noticeVersion) return;
        // Commit the scan and the live queue boundary together, even if the
        // first network request fails or Quick Access closes immediately.
        delete state.milestoneCursor;
        delete state.lifetimeSummary;
        delete state.idleSince;
        state.since = Date.now();
        state.notice = noticeVersion;
        state.importing = beginImport(state.since);
        state.evidenceReview ??= { after: 0, through: state.cursor, complete: state.cursor === 0, catalog: 2 };
      } else {
        state.since = 0;
        if (!state.importing?.complete) delete state.importing;
        tx.objectStore("ac_cloud_outbox").delete(viewerRange(viewer));
      }
      state.enabled = enabled;
      state.pendingPause = pendingPause;
      state.reviewConsent = reviewConsent;
      store.put(state);
    };
    await complete;
    for (const listener of accessListeners) listener(viewer);
  } finally { db.close(); }
}

async function grant(viewer: string) {
  const value = await backend("account", viewer, { action: "enable", version: noticeVersion });
  if (!value?.ok || value.version !== noticeVersion || value.access !== "sync") {
    throw new Error("AC permission not confirmed");
  }
}

// Stop locally first, even offline. Only retry a withdrawal, never an opt-in.
async function withdraw(viewer: string, action: "pause" | "stopImport" = "pause", review = false) {
  await changeAcCloud(viewer, false, true, review);
  const result = await backend("account", viewer, { action }).catch(() => undefined);
  if (result?.disconnected) await clearCloudCache(viewer);
  else if (result?.ok && result.access === "off") await changeAcCloud(viewer, false, false, review);
}

export function setAcCloudEnabled(viewer: string, enabled: boolean) {
  joining.delete(viewer);
  return serialize(viewer, async () => {
    if (enabled) {
      await grant(viewer);
      await changeAcCloud(viewer, true);
    } else {
      const state = await readAcCloud(viewer);
      if (state.enabled || state.pendingPause || (state.importing && !state.importing.complete)) await withdraw(viewer);
    }
  });
}

async function saveImport(viewer: string, importing: ImportProgress | undefined) {
  const db = await openLedger();
  try {
    const tx = db.transaction("ac_cloud_state", "readwrite");
    const complete = committed(tx);
    const store = tx.objectStore("ac_cloud_state");
    const current = store.get(viewer);
    current.onsuccess = () => {
      const state: CloudState = current.result ?? fallback(viewer);
      if (importing) {
        state.importing = importing;
        state.notice = noticeVersion;
        state.pendingPause = false;
      }
      else delete state.importing;
      store.put(state);
    };
    await complete;
  } finally { db.close(); }
}

export function startAcCloudImport(viewer: string) {
  return serialize(viewer, async () => {
    const state = await readAcCloud(viewer);
    if (!state.enabled || state.pendingPause || state.notice !== noticeVersion) return;
    if (state.importing && !state.importing.complete) return;
    await saveImport(viewer, beginImport(Date.now()));
  });
}

export function stopAcCloudImport(viewer: string) {
  return serialize(viewer, async () => {
    const state = await readAcCloud(viewer);
    if (!state.enabled && state.importing && !state.importing.complete) await withdraw(viewer, "stopImport");
    await saveImport(viewer, undefined);
  });
}

async function prepareImportPage(db: IDBDatabase, viewer: string, progress: ImportProgress) {
  const tx = db.transaction(["ac_history", "ac_integrity"]);
  const records = tx.objectStore("ac_history");
  const checks = tx.objectStore("ac_integrity");
  const range = IDBKeyRange.bound([viewer, "unlocks", progress.after], [viewer, "unlocks", []], true, true);
  const owners = await result(records.getAll(range, 32)) as HistoryRow[];
  const eligible = await Promise.all(owners.map(async owner => {
    const eventId = owner.data?.["eventId"];
    // Rarity enrichment can refresh the owner after opt-in. The original
    // event below determines whether the unlock existed at the cutoff.
    if (owner.data?.["earned"] !== true || typeof eventId !== "string") return;
    const fact = await result(records.get([viewer, "unlock_events", eventId])) as HistoryRow | undefined;
    if (!fact || fact.observed > progress.startedAt) return;
    const data = fact.data;
    const provider = data?.["provider"];
    const at = data?.["at"];
    if (typeof provider !== "string" || typeof at !== "number" || at !== owner.data["at"] || at > progress.startedAt
      || (data["type"] !== "earned" && data["type"] !== "corrected")
      || data["accuracy"] === "estimated" || data["verification"] === "flagged"
      || (data["identity"] !== undefined && data["identity"] !== owner.key)) return;
    const [ownerCheck, factCheck] = await Promise.all([owner, fact].map(row => readIntegrity(checks, row)));
    if (!ownerCheck || !factCheck) return;
    const unlock = cloudUnlock(owner.key, provider, at);
    if (!unlock || ownerCheck.legacy || factCheck.legacy) return unlock;
    return attachEvidence(records, checks, viewer, unlock, owner, fact);
  }));
  const unlocks = eligible.filter((row): row is ScoringUnlock => row !== undefined);
  return {
    unlocks,
    next: { ...progress, after: owners.at(-1)?.key ?? progress.after,
      eligible: progress.eligible + unlocks.length, complete: owners.length < 32 },
  };
}

async function readIntegrity(checks: IDBObjectStore, row: HistoryRow) {
  const check = await result(checks.get([row.viewer, historyId("ac_history", row)])) as IntegrityRow | undefined;
  if (check && check.digest === historyDigest("ac_history", row, check.legacy)) return check;
}

async function attachEvidence(records: IDBObjectStore, checks: IDBObjectStore, viewer: string, unlock: Unlock,
  owner: HistoryRow, fact: HistoryRow, allowConfirmation = true): Promise<ScoringUnlock> {
  const snapshot = { identity: unlock.identity, earnedAt: unlock.earnedAt };
  if (unlock.identity[0] === "steam") return snapshot;
  const [conflict, confirmation] = await Promise.all([
    result(records.getKey([viewer, "verification", "conflict:" + fact.key])),
    allowConfirmation ? result(records.get([viewer, "verification", "provider:" + fact.key])) as Promise<HistoryRow | undefined> : undefined,
  ]);
  if (conflict !== undefined) return snapshot;
  const checked = confirmation && await readIntegrity(checks, confirmation);
  const evidence = cloudEvidence(viewer, owner, fact, checked?.legacy === false ? confirmation : undefined);
  return evidence ? { ...snapshot, evidence } : snapshot;
}

async function reviewUnlock(records: IDBObjectStore, checks: IDBObjectStore, viewer: string, unlock: Unlock, synced = false) {
  const snapshot = { identity: unlock.identity, earnedAt: unlock.earnedAt };
  const [provider, hash] = unlock.identity;
  if (provider === "steam" || !hash) return snapshot;
  const indexed = await result(checks.index("cloudKey").get([viewer, hash])) as IntegrityRow | undefined;
  if (!indexed) return snapshot;
  const key = cloudOwnerKey(indexed.id);
  if (!key || cloudHistoryHash(key) !== hash) return snapshot;
  const owner = await result(records.get([viewer, "unlocks", key])) as HistoryRow | undefined;
  const eventId = owner?.data?.["eventId"];
  if (!owner || owner.data["earned"] !== true || owner.data["at"] !== unlock.earnedAt || typeof eventId !== "string"
    || indexed.digest !== historyDigest("ac_history", owner, indexed.legacy)) return snapshot;
  const fact = await result(records.get([viewer, "unlock_events", eventId])) as HistoryRow | undefined;
  if (!fact || fact.data?.["at"] !== unlock.earnedAt || fact.data["provider"] !== provider) return snapshot;
  const checked = await readIntegrity(checks, fact);
  if (!checked) return snapshot;
  const legacy = indexed.legacy || checked.legacy;
  if (legacy) {
    // Older records lack verification fields. The synced receipt fixes their private identity and date,
    // and the usual provider-specific checks still apply to their local evidence.
    if (!synced || !indexed.legacy || !checked.legacy || owner.data["origin"] !== undefined || fact.data["origin"] !== undefined
      || fact.data["verifiedBy"] !== undefined || fact.data["verification"] !== undefined || fact.data["flags"] !== undefined) return snapshot;
  }
  return attachEvidence(records, checks, viewer, unlock, owner, fact, !legacy);
}

async function prepareQueue(db: IDBDatabase, viewer: string) {
  const tx = db.transaction(["ac_cloud_outbox", "ac_history", "ac_integrity"]);
  const queue = await result(tx.objectStore("ac_cloud_outbox").getAll(viewerRange(viewer), 32)) as Outbox[];
  const records = tx.objectStore("ac_history");
  const checks = tx.objectStore("ac_integrity");
  const unlocks = await Promise.all(queue.filter(validPrivateUnlock).map(row => reviewUnlock(records, checks, viewer, row)));
  return { queue, unlocks };
}

async function prepareEvidenceReview(db: IDBDatabase, viewer: string, progress: EvidenceReview) {
  const tx = db.transaction(["ac_cloud_unlocks", "ac_history", "ac_integrity"]);
  const range = IDBKeyRange.bound([viewer, progress.after], [viewer, progress.through], true);
  const rows = await result(tx.objectStore("ac_cloud_unlocks").getAll(range, 32)) as RemoteUnlock[];
  const records = tx.objectStore("ac_history");
  const checks = tx.objectStore("ac_integrity");
  const examined = await Promise.all(rows.filter(validPrivateUnlock).map(row => reviewUnlock(records, checks, viewer, row, true)));
  const after = rows.at(-1)?.sequence ?? progress.after;
  return { unlocks: examined.filter(row => "evidence" in row),
    next: { ...progress, after, complete: rows.length < 32 || after === progress.through } };
}

// This only removes the remote mirror and outgoing queue. The original history
// and milestones are in different stores, even after cloud erasure.
async function clearCloudCache(viewer: string) {
  joining.delete(viewer);
  const db = await openLedger();
  try {
    const tx = db.transaction(["ac_cloud_state", "ac_cloud_outbox", "ac_cloud_unlocks"], "readwrite");
    const done = committed(tx);
    tx.objectStore("ac_cloud_state").delete(viewer);
    for (const name of ["ac_cloud_outbox", "ac_cloud_unlocks"]) tx.objectStore(name).delete(viewerRange(viewer));
    await done;
    for (const listener of accessListeners) listener(viewer);
  } finally { db.close(); }
}

export function endAcCloudSessions(viewer: string, action: "stopAll" | "delete", assertViewer: () => void) {
  return serialize(viewer, async () => {
    assertViewer();
    const result = await backend("account", viewer, { action });
    if (!result?.ok || !result.revoked) throw new Error("AC request not confirmed");
    await clearCloudCache(viewer);
  });
}

// Keep the one-step choice in memory only, scoped to this Steam session.
// An old browser login or a restored device token never grants consent.
const joining = new Map<string, number>();
export function joiningAcCloud(viewer: string) {
  return (joining.get(viewer) ?? 0) > Date.now();
}

async function finishJoin(viewer: string, deadline: number) {
  if (joining.get(viewer) !== deadline) return;
  if (!joiningAcCloud(viewer) || viewer !== readDeckySteamShortcutViewer()) {
    joining.delete(viewer);
    return;
  }
  try {
    if (await acCloudConnection(viewer) !== "pending") return;
  } catch {
    // A transient status failure can retry. The join is consumed before grant.
  }
  if (joining.get(viewer) === deadline) setTimeout(() => void finishJoin(viewer, deadline), 5000);
}

export function beginAcCloudLogin(viewer: string) {
  return serialize(viewer, async () => {
    if (viewer !== readDeckySteamShortcutViewer()) throw Error("AC viewer changed");
    await clearCloudCache(viewer);
    const value = await backend("start", viewer);
    if (!value?.ok || !value.signInUrl) throw new Error("Cloud sign-in");
    const deadline = Date.now() + 10 * 60_000;
    joining.set(viewer, deadline);
    setTimeout(() => void finishJoin(viewer, deadline), 4000);
    return value.signInUrl;
  });
}

export function acCloudConnection(viewer: string) {
  return serialize(viewer, async () => {
    const value = await backend("status", viewer);
    if (value?.disconnected) {
      await clearCloudCache(viewer);
      return "disconnected" as const;
    }
    if (!value?.ok) throw new Error("Cloud unavailable");
    if (!value.connected) return "pending" as const;
    const join = joiningAcCloud(viewer);
    joining.delete(viewer);
    if (join && viewer === readDeckySteamShortcutViewer()) {
      await grant(viewer);
      if (viewer !== readDeckySteamShortcutViewer()) {
        await withdraw(viewer);
        throw Error("AC viewer changed");
      }
      await changeAcCloud(viewer, true);
      // Upload only after this serialized status check releases its lock.
      scheduleCloudUpload?.(viewer);
      return "connected" as const;
    }
    const state = await readAcCloud(viewer);
    // Retire old pilot grants on this device so a local-only switch cannot
    // leave an older comparison or import permission active on the service.
    if (state.pendingPause || ((!state.enabled || state.notice !== noticeVersion)
      && (value.access === "sync" || value.access === "import"))) {
      await withdraw(viewer, "pause", state.enabled || state.reviewConsent);
    } else if (state.enabled && value.access !== "sync") {
      await changeAcCloud(viewer, false, false, true);
    }
    return "connected" as const;
  });
}

export function disconnectAcCloud(viewer: string) {
  return serialize(viewer, async () => {
    await changeAcCloud(viewer, false);
    await saveImport(viewer, undefined);
    const value = await backend("disconnect", viewer);
    if (!value?.disconnected) throw new Error("Cloud disconnect");
    await clearCloudCache(viewer);
  });
}

export function startAcCloudAutoSync(currentViewer: () => string | undefined) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let queuedViewer: string | undefined;
  let uploading = false;
  const allowed = (viewer: string) => scheduleCloudUpload === schedule
    && viewer === currentViewer() && globalThis.navigator?.onLine !== false;

  function schedule(viewer: string) {
    if (!allowed(viewer)) return;
    queuedViewer = viewer;
    if (timer === undefined && !uploading) timer = setTimeout(upload, 250);
  }

  function upload() {
    timer = undefined;
    const viewer = queuedViewer;
    queuedViewer = undefined;
    if (!viewer || !allowed(viewer)) return;
    uploading = true;
    const done = () => {
      uploading = false;
      if (queuedViewer) schedule(queuedViewer);
    };
    void syncAcCloud(viewer, () => allowed(viewer)).then(done, done);
  }

  function onOnline() {
    const viewer = currentViewer();
    if (viewer) schedule(viewer);
  }

  scheduleCloudUpload = schedule;
  globalThis.addEventListener?.("online", onOnline);
  return () => {
    if (scheduleCloudUpload === schedule) scheduleCloudUpload = undefined;
    clearTimeout(timer);
    queuedViewer = undefined;
    globalThis.removeEventListener?.("online", onOnline);
  };
}

const liveChecks = new Map<string, () => void>();

function checkLiveSteamUnlock(viewer: string, row: Outbox) {
  const appId = row.steamAppId;
  if (!appId) return;
  const key = `${viewer}:${appId}`;
  liveChecks.get(key)?.();
  let active = true;
  let timer: ReturnType<typeof setTimeout>;
  const cancel = () => { active = false; clearTimeout(timer); };
  liveChecks.set(key, cancel);
  const finish = () => {
    cancel();
    if (liveChecks.get(key) === cancel) liveChecks.delete(key);
  };

  async function check(attempt: number) {
    try {
      if (!active || viewer !== readDeckySteamShortcutViewer() || !await comparisonSyncEnabled(viewer) || !active) return finish();
      const result = await backend("steamUnlock", viewer, { appId, key: row.key, earnedAt: row.earnedAt });
      if (!active || viewer !== readDeckySteamShortcutViewer()) return finish();
      if (result?.ok && result.updated) cloudScoreChanged(viewer);
      if (result?.ok && result.confirmed) return finish();
      if (result?.ok && result.retry === false) return finish();
    } catch { /* Retry a transient provider or connection failure. */ }
    if (active && attempt < 2) timer = setTimeout(() => void check(attempt + 1), attempt === 0 ? 11_000 : 25_000);
    else finish();
  }
  void check(0);
}

// Only the minute timer backs off. Live unlocks, opt-in and manual sync run immediately.
export function syncAcCloud(viewer: string, liveUploadAllowed?: () => boolean, background = false) {
  return serialize(viewer, async () => {
    const { pending, synced: _synced, ...state } = await readAcCloud(viewer);
    if (liveUploadAllowed && (!liveUploadAllowed() || !pending || state.pendingPause
      || !state.enabled || state.notice !== noticeVersion)) return;
    if (state.pendingPause) return withdraw(viewer, "pause", state.reviewConsent);
    if (!state.enabled) {
      if (state.importing && !state.importing.complete) await withdraw(viewer);
      return;
    }
    if (state.notice !== noticeVersion) return withdraw(viewer, "pause", true);
    const milestones = readCloudMilestones(viewer);
    const summary = milestones && lifetimeMilestoneStats(milestones);
    const signature = summary && JSON.stringify(summary);
    let { cursor } = state;
    // Review existing pilot receipts once for links that aged out of scoring.
    // Keep the original cursor, identity and dates during the review.
    let evidenceReview: EvidenceReview = state.evidenceReview?.catalog === 2
      ? state.evidenceReview : { after: 0, through: cursor, complete: cursor === 0, catalog: 2 };
    const idleFor = Date.now() - (state.idleSince ?? 0);
    if (background && !pending && state.idleSince !== undefined && idleFor >= 0 && idleFor < 600_000
      && signature === state.lifetimeSummary && evidenceReview.complete
      && (!state.importing || state.importing.complete)
      && !milestonePage(viewer, milestones, state.milestoneCursor)) return;
    const db = await openLedger();
    try {
      // Bound the amount of work in one update. Unsent pages stay in IndexedDB.
      for (let page = 0; page < 4; page++) {
        // A live unlock can upload while a longer import or review waits for the regular sync.
        const imported = !liveUploadAllowed && state.importing && !state.importing.complete
          ? await prepareImportPage(db, viewer, state.importing) : undefined;
        const reviewed = !liveUploadAllowed && !imported && !evidenceReview.complete && page % 2 === 0
          ? await prepareEvidenceReview(db, viewer, evidenceReview) : undefined;
        const queued = !imported && !reviewed ? await prepareQueue(db, viewer) : undefined;
        if (liveUploadAllowed && (!queued?.queue.length || !liveUploadAllowed())) break;
        const liveSteam = new Map<number, Outbox>();
        for (const row of queued?.queue ?? []) {
          const appId = row.steamAppId;
          if (!appId || !validPrivateUnlock(row) || row.identity[0] !== "steam" || Date.now() - row.earnedAt >= 120_000) continue;
          if ((liveSteam.get(appId)?.earnedAt ?? 0) < row.earnedAt) liveSteam.set(appId, row);
        }
        const lifetime = milestonePage(viewer, milestones, state.milestoneCursor);
        const value = await backend("sync", viewer, {
          ...(lifetime && { milestones: lifetime.payload }),
          ...(summary && signature !== state.lifetimeSummary && { summary }),
          cursor, unlocks: imported?.unlocks ?? reviewed?.unlocks ?? queued?.unlocks ?? [],
          ...(liveSteam.size ? { liveSteam: true } : {}),
        });
        if (value?.disconnected) return clearCloudCache(viewer);
        if (value?.consentRequired) return changeAcCloud(viewer, false, false, true);
        if (!value?.ok || !Array.isArray(value.unlocks) || value.unlocks.length > 50
          || typeof value.cursor !== "number" || !Number.isSafeInteger(value.cursor) || value.cursor < cursor
          || (value.hasMore && value.cursor === cursor)
          || value.unlocks.some(row => !Number.isSafeInteger(row?.sequence) || row.sequence <= cursor
            || row.sequence > value.cursor! || !Number.isSafeInteger(row.earnedAt)
            || !Array.isArray(row.identity) || row.identity.length !== 5 || row.identity.some(part => typeof part !== "string"))) {
          throw new Error("Cloud sync unsuccessful");
        }
        cursor = value.cursor;
        const tx = db.transaction(["ac_cloud_state", "ac_cloud_outbox", "ac_cloud_unlocks"], "readwrite");
        const complete = committed(tx);
        for (const { identity, earnedAt, sequence } of value.unlocks) {
          tx.objectStore("ac_cloud_unlocks").put({ viewer, identity, earnedAt, sequence });
        }
        for (const row of queued?.queue ?? []) tx.objectStore("ac_cloud_outbox").delete([viewer, row.key]);
        if (lifetime && value.milestonesApplied) state.milestoneCursor = lifetime.next;
        if (value.summaryApplied && signature) state.lifetimeSummary = signature;
        state.cursor = cursor;
        state.lastSync = Date.now();
        // Keep polling each minute while receiving pages or sending local changes.
        if (!value.hasMore && !value.unlocks.length && !queued?.queue.length && !imported && !reviewed
          && !lifetime && signature === state.lifetimeSummary) state.idleSince = state.lastSync;
        else delete state.idleSince;
        if (imported) state.importing = imported.next;
        if (reviewed) evidenceReview = reviewed.next;
        state.evidenceReview = evidenceReview;
        tx.objectStore("ac_cloud_state").put(state);
        await complete;
        for (const row of liveSteam.values()) checkLiveSteamUnlock(viewer, row);
        if (value.summaryApplied || value.milestonesApplied || queued?.unlocks.length || imported?.unlocks.length || reviewed?.unlocks.length || value.unlocks.length) cloudScoreChanged(viewer);
        if (!(lifetime?.more && value.milestonesApplied) && !value.hasMore && !imported && !reviewed && (queued?.queue.length ?? 0) < 32
          && (liveUploadAllowed || evidenceReview.complete)) break;
      }
    } finally { db.close(); }
  });
}
