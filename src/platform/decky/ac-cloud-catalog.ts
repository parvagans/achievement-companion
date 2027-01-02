import { cloudScoreChanged } from "./ac-cloud-score-refresh";
import { isCloudCatalogId } from "./ac-cloud-evidence";
import { comparisonSyncEnabled } from "./ac-cloud-sync";
import { cloudHistoryHash } from "./ac-history-db";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";

export type CatalogDisplay = { name: string; game?: string; description?: string; icon?: string; rate?: number };
const trophyDomains = ["image.api.playstation.com", "psnobj.prod.dl.playstation.net", "image.playstation.com"];
const xboxDomains = ["xboxlive.com", "xbox.com", "xboxservices.com", "microsoft.com", "s-microsoft.com", "live.com", "msgamestudios.com"];

// WebP thumbnails are generated from earned, embedded badge images only.
// A live URL always takes precedence over a thumbnail in the catalog.
export function isCatalogThumbnail(icon: string): boolean {
  if (icon.length > 2048 || !/^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+={0,2}$/u.test(icon)) return false;
  try {
    const data = atob(icon.slice(23));
    const u16 = (at: number) => data.charCodeAt(at) + data.charCodeAt(at + 1) * 256;
    const u32 = (at: number) => u16(at) + u16(at + 2) * 65536;
    return data.length >= 30 && data.startsWith("RIFF") && u32(4) === data.length - 8
      && data.slice(8, 16) === "WEBPVP8 " && u32(16) + (u32(16) % 2) === data.length - 20
      && data.slice(23, 26) === "\x9d\x01\x2a" && u16(26) === 48 && u16(28) === 48;
  } catch { return false; }
}

export function catalogDisplayIcon(provider: string, value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 2048) return;
  if (providers.has(provider) && isCatalogThumbnail(value)) return value;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port || url.search || url.hash) return;
    if (provider === "retroachievements") {
      if (!["i.retroachievements.org", "media.retroachievements.org", "retroachievements.org"].includes(url.hostname)) return;
      const badge = /^\/Badge\/(\d{1,12})(?:_lock)?\.png$/iu.exec(url.pathname);
      return badge ? "https://i.retroachievements.org/Badge/" + badge[1] + ".png" : undefined;
    }
    const localTrophy = provider === "psn" || provider === "rpcs3" || provider === "shadps4";
    const domains = localTrophy ? trophyDomains
      : provider === "xbox-network" || provider === "xenia" ? xboxDomains
      : provider === "gog" ? ["gog.com", "gog-statics.com"] : [];
    if (domains.some(domain => url.hostname === domain || (!localTrophy && url.hostname.endsWith("." + domain)))) return url.href;
  } catch { /* Local or unavailable artwork is omitted. */ }
}

type CatalogRow = { id: string; points?: number; grade?: string; hidden?: boolean; requirement?: number; psnDisplay?: CatalogDisplay; display?: CatalogDisplay };
export type CloudCatalogInput = { provider: string; game: string; group: string; rows: readonly CatalogRow[];
  completion?: { id: string; at: number; platinum?: true } };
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
    const { id, points, grade, hidden, requirement, psnDisplay, display } = row;
    if (!validId(id) || rows.has(id) || (points !== undefined && (!Number.isSafeInteger(points) || points < 0 || points > 100_000))
      || (grade !== undefined && !grades.has(grade)) || (hidden !== undefined && typeof hidden !== "boolean")
      || (requirement !== undefined && (!Number.isSafeInteger(requirement) || requirement < 2 || requirement > 2_147_483_647))) return;
    rows.set(id, { id, ...(points === undefined ? {} : { points }), ...(grade === undefined ? {} : { grade }),
      ...(hidden === undefined ? {} : { hidden }), ...(requirement === undefined ? {} : { requirement }),
      ...(provider === "psn" && psnDisplay && { psnDisplay }), ...(provider !== "steam" && display && { display }) });
  }
  const {completion} = input;
  if (completion && (provider === "steam" || !rows.has(completion.id)
    || (completion.platinum && (!["psn","rpcs3","shadps4"].includes(provider) || rows.get(completion.id)?.grade !== "platinum"))
    || !Number.isSafeInteger(completion.at) || completion.at <= 0)) return;
  return { provider, game, group, rows: [...rows.keys()].sort().map(id => rows.get(id)!),
    ...(completion && {completion}) };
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
async function addMissingThumbnails(catalog: CloudCatalogInput, viewer: string) {
  // Bound both CPU work and additional bytes for unusually large sets.
  let remaining = 240 * 1024;
  for (const row of catalog.rows) {
    const display = row.display ?? row.psnDisplay;
    const source = display && !display.icon && embeddedSources.get(display);
    if (!source || !display) continue;
    if (remaining < 2048 || viewer !== readDeckySteamShortcutViewer()) break;
    try {
      const badge = new Image();
      badge.src = source;
      await badge.decode();
      if (!badge.naturalWidth || !badge.naturalHeight || badge.naturalWidth > 1024 || badge.naturalHeight > 1024) continue;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 48;
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) continue;
      context.fillStyle = "#11273b";
      context.fillRect(0, 0, 48, 48);
      context.drawImage(badge, 0, 0, 48, 48);
      const thumb = canvas.toDataURL("image/webp", 0.75);
      if (isCatalogThumbnail(thumb)) {
        display.icon = thumb;
        remaining -= thumb.length;
      }
    } catch { /* Missing art never prevents the catalog from syncing. */ }
  }
}

const embeddedSources = new WeakMap<CatalogDisplay, string>();
export function rememberEarnedBadge(display: CatalogDisplay, source: string | undefined): void {
  if (!display.icon && source && source.length <= 512 * 1024 && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/u.test(source)) {
    embeddedSources.set(display, source);
  }
}

export async function publishCloudCatalog(input: CloudCatalogInput): Promise<void> {
  const viewer = readDeckySteamShortcutViewer();
  if (!viewer) return;
  let payload = normalizeCatalog(input);
  if (!payload) return;
  const encoder = new TextEncoder();
  const maxBytes = 1024 * 1024;
  let serialized = JSON.stringify(payload);
  if (encoder.encode(serialized).length > maxBytes) {
    // Large sets still contribute their achievement IDs to scoring.
    payload = { ...payload, rows: payload.rows.map(({ display: _display, psnDisplay: _psnDisplay, ...row }) => row) };
    serialized = JSON.stringify(payload);
    if (encoder.encode(serialized).length > maxBytes) return;
  }
  try {
    if (!await comparisonSyncEnabled(viewer) || viewer !== readDeckySteamShortcutViewer()
      || globalThis.navigator?.onLine === false) return;
  } catch { return; }
  const key = cloudHistoryHash(`${viewer}:${serialized}`);
  const attempt = beginAttempt(key);
  if (!attempt) return;
  try {
    if (typeof Image !== "undefined" && payload.rows.some(row => {
      const display = row.display ?? row.psnDisplay;
      return display && embeddedSources.has(display);
    })) {
      // Keep the original catalog immutable and the publish key independent of the encoded artwork.
      const copy = payload.rows.map(row => {
        const original = row.display ?? row.psnDisplay;
        const source = original && embeddedSources.get(original);
        if (!original || !source) return row;
        const display = { ...original };
        rememberEarnedBadge(display, source);
        return row.display ? { ...row, display } : { ...row, psnDisplay: display };
      });
      const enriched = { ...payload, rows: copy };
      await addMissingThumbnails(enriched, viewer);
      if (viewer !== readDeckySteamShortcutViewer() || !await comparisonSyncEnabled(viewer)) return;
      if (encoder.encode(JSON.stringify(enriched)).length <= maxBytes) payload = enriched;
    }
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
