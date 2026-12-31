import { cloudScoreChanged } from "./ac-cloud-score-refresh";
import { isCloudCatalogId } from "./ac-cloud-evidence";
import { comparisonSyncEnabled } from "./ac-cloud-sync";
import { cloudHistoryHash } from "./ac-history-db";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";

type CatalogRow = { id: string; points?: number; grade?: string; hidden?: boolean; requirement?: number };
export type CloudCatalogInput = { provider: string; game: string; group: string; rows: readonly CatalogRow[] };
type Attempt = { failures: number; retryAt: number; pending: boolean };
type CatalogResult = { ok: true; revision: string; total: number; status: string };

const providers = new Set(["steam", "retroachievements", "psn", "xbox-network", "gog", "xenia", "rpcs3", "shadps4"]);
const grades = new Set(["bronze", "silver", "gold", "platinum"]);
const statuses = new Set(["provisional", "corroborated", "verified"]);
const attempts = new Map<string, Attempt>();
const maxAttempts = 128;
const successInterval = 24 * 60 * 60 * 1000;
const retryInterval = 30_000;
const maxRetryInterval = 30 * 60 * 1000;
const successMarker = "ac-cloud-catalog-success";

function isSteamCatalogId(value: unknown): value is string {
  return typeof value === "string" && value.length >= 1 && value.length <= 160 && value.trim() === value
    && value !== "." && value !== ".." && !/[^\x20-\x7e]|[/\\]|^[A-Za-z]:/u.test(value);
}

function normalizeCatalog(input: CloudCatalogInput): CloudCatalogInput | undefined {
  if (!input || !providers.has(input.provider) || !isCloudCatalogId(input.game) || !isCloudCatalogId(input.group)
    || !Array.isArray(input.rows) || input.rows.length < 1 || input.rows.length > 8192) return;
  const { provider, game, group } = input;
  const validId = provider === "steam" ? isSteamCatalogId : isCloudCatalogId;
  const rows = new Map<string, CatalogRow>();
  for (const row of input.rows) {
    if (!row) return;
    const { id, points, grade, hidden, requirement } = row;
    if (!validId(id) || rows.has(id) || (points !== undefined && (!Number.isSafeInteger(points) || points < 0 || points > 100_000))
      || (grade !== undefined && !grades.has(grade)) || (hidden !== undefined && typeof hidden !== "boolean")
      || (requirement !== undefined && (!Number.isSafeInteger(requirement) || requirement < 2 || requirement > 2_147_483_647))) return;
    rows.set(id, { id, ...(points === undefined ? {} : { points }), ...(grade === undefined ? {} : { grade }),
      ...(hidden === undefined ? {} : { hidden }), ...(requirement === undefined ? {} : { requirement }) });
  }
  return { provider, game, group, rows: [...rows.keys()].sort().map(id => rows.get(id)!) };
}

function beginAttempt(key: string) {
  const previous = attempts.get(key);
  if (previous && (previous.pending || previous.retryAt > Date.now())) return;
  if (!previous && attempts.size >= maxAttempts) {
    const oldest = [...attempts].find(([, attempt]) => !attempt.pending);
    if (!oldest) return;
    attempts.delete(oldest[0]);
  }
  const attempt = { failures: previous?.failures ?? 0, retryAt: 0, pending: true };
  attempts.delete(key);
  attempts.set(key, attempt);
  return attempt;
}

function markSuccess(key: string, revision: string) {
  try { localStorage.setItem(successMarker, cloudHistoryHash(JSON.stringify([key, revision, Date.now()]))); }
  catch { /* Catalog publishing works when local storage is unavailable. */ }
}

// Providers call this with a complete catalog from a live source.
export async function publishCloudCatalog(input: CloudCatalogInput): Promise<void> {
  const viewer = readDeckySteamShortcutViewer();
  if (!viewer) return;
  const payload = normalizeCatalog(input);
  if (!payload) return;
  const serialized = JSON.stringify(payload);
  if (serialized.length > 1024 * 1024) return; // Normalized fields contain only ASCII.
  try {
    if (!await comparisonSyncEnabled(viewer) || viewer !== readDeckySteamShortcutViewer()
      || globalThis.navigator?.onLine === false) return;
  } catch { return; }
  const key = cloudHistoryHash(`${viewer}:${serialized}`);
  const attempt = beginAttempt(key);
  if (!attempt) return;
  try {
    const result = await callDeckyBackendMethod<CatalogResult>("ac_cloud_request", "catalog", viewer, payload);
    if (result?.ok !== true || result.total !== payload.rows.length || !statuses.has(result.status)
      || typeof result.revision !== "string" || result.revision.length !== 64 || /[^a-f0-9]/u.test(result.revision)
      || viewer !== readDeckySteamShortcutViewer()) return;
    attempt.failures = 0;
    attempt.retryAt = Date.now() + successInterval;
    markSuccess(key, result.revision);
    if (payload.provider !== "steam") cloudScoreChanged(viewer);
  } catch { /* The next complete observation can retry after the backoff. */ }
  finally {
    if (!attempt.retryAt) {
      attempt.retryAt = Date.now() + Math.min(maxRetryInterval, retryInterval * 2 ** attempt.failures);
      attempt.failures = Math.min(attempt.failures + 1, 6);
    }
    attempt.pending = false;
  }
}
