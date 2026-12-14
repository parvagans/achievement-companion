import { isIntegerInRange, isLocalTrophyRecord, isLocalTrophyText, parseLocalTrophy, type LocalTrophy } from "../local-emulators/trophies";

const setIdPattern = /^NPWR[0-9]{5}_[0-9]{2}$/u;
const artworkPattern = /^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/u;
export const maxRpcs3Trophies = 1_000;
const maxTrophySets = 64;
const maxTotalIconBytes = 512 * 1_024;

export type Rpcs3TrophyNotice =
  | "needs-initialization"
  | "needs-collection-initialization"
  | "ambiguous-trophy-set"
  | "iso-metadata-unavailable";

export interface Rpcs3IncompleteProgress {
  readonly verifiedEarned: number;
  readonly verifiedTotal: number;
  readonly total: number;
}

function isTitle(title: unknown): title is string {
  return isLocalTrophyText(title, 256) && title.trim() !== "";
}

function readTrophySet(value: unknown) {
  if (!isLocalTrophyRecord(value)) return undefined;
  const { setId, title, trophies } = value;
  if (typeof setId !== "string" || !setIdPattern.test(setId) || !isTitle(title)
    || !Array.isArray(trophies) || trophies.length === 0 || trophies.length > maxRpcs3Trophies) return undefined;

  const ids = new Set<number>();
  const rows: LocalTrophy<number>[] = [];
  let iconBytes = 0;
  let platinumEarned = false;
  for (const raw of trophies) {
    if (!isLocalTrophyRecord(raw)) return undefined;
    const id = raw["id"];
    if (!isIntegerInRange(id, 0, maxRpcs3Trophies - 1) || ids.has(id)) return undefined;
    const parsed = parseLocalTrophy(raw, id, artworkPattern);
    if (parsed === undefined) return undefined;
    ids.add(id);
    iconBytes += parsed.iconBytes;
    if (iconBytes > maxTotalIconBytes) return undefined;
    platinumEarned ||= parsed.trophy.unlocked && parsed.trophy.grade === "platinum";
    rows.push(parsed.trophy);
  }
  return { setId, title, trophies: rows, iconBytes, platinumEarned };
}

export function parseRpcs3Trophies(response: unknown) {
  if (!isLocalTrophyRecord(response) || response["status"] !== "ready" || !isTitle(response["title"])) return undefined;
  const { title, sets: entries } = response;
  if (entries === undefined) {
    const base = readTrophySet(response);
    return base === undefined ? undefined : { title, base, additional: [], platinumEarned: base.platinumEarned };
  }
  if (!Array.isArray(entries) || entries.length < 2 || entries.length > maxTrophySets
    || response["setId"] !== undefined || response["trophies"] !== undefined) return undefined;

  const setIds = new Set<string>();
  const sets = [];
  let total = 0;
  let iconBytes = 0;
  for (const entry of entries) {
    const set = readTrophySet(entry);
    if (set === undefined || setIds.has(set.setId)) return undefined;
    setIds.add(set.setId);
    total += set.trophies.length;
    iconBytes += set.iconBytes;
    if (total > maxRpcs3Trophies || iconBytes > maxTotalIconBytes) return undefined;
    sets.push(set);
  }
  const [base, ...additional] = sets;
  return base === undefined ? undefined : { title, base, additional, platinumEarned: sets.every(set => set.platinumEarned) };
}

export function readRpcs3TrophyUnavailable(response: unknown): Rpcs3TrophyNotice | Rpcs3IncompleteProgress | undefined {
  if (!isLocalTrophyRecord(response) || response["status"] !== "unavailable") return undefined;
  const { reason, progress } = response;
  if (reason === "trophy-progress-incomplete" && isLocalTrophyRecord(progress)) {
    const { verifiedEarned, verifiedTotal, total } = progress;
    if (typeof verifiedEarned === "number" && Number.isSafeInteger(verifiedEarned) && verifiedEarned >= 0
      && typeof verifiedTotal === "number" && Number.isSafeInteger(verifiedTotal) && verifiedTotal >= verifiedEarned
      && verifiedTotal > 0 && typeof total === "number" && Number.isSafeInteger(total)
      && total > verifiedTotal && total <= maxRpcs3Trophies) return { verifiedEarned, verifiedTotal, total };
  }
  return reason === "needs-initialization" || reason === "needs-collection-initialization"
    || reason === "ambiguous-trophy-set" || reason === "iso-metadata-unavailable" ? reason : undefined;
}
