import { isIntegerInRange, isLocalTrophyRecord, isLocalTrophyText, parseLocalTrophy, type LocalTrophy } from "../local-emulators/trophies";

const titleIdPattern = /^CUSA[0-9]{5}$/u;
const trophyIdPattern = /^NPWR([0-9]{5})_([0-9]{2}):(0|[1-9][0-9]{0,2})$/u;
const artworkPattern = /^iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/u;
export const shadPs4TrophiesPerSet = 128;
const maxTrophySets = 8;
const baseGameGroupId = -1;
// Keep this budget in sync with the shadPS4 trophy reader.
const maxTotalIconBytes = 2 * 1_024 * 1_024;

type TrophyGroup = { readonly trophies: LocalTrophy<string>[] } & (
  { readonly name: string } | { readonly groupId: number }
);

export function readShadPs4TrophyId(id: string) {
  const match = trophyIdPattern.exec(id);
  if (match === null) return undefined;
  const trophy = Number(match[3]);
  return trophy < shadPs4TrophiesPerSet ? { set: Number(match[1]), revision: Number(match[2]), trophy } : undefined;
}

export function parseShadPs4Trophies(response: unknown) {
  if (!isLocalTrophyRecord(response) || response["status"] !== "matched") return undefined;
  const { titleId, title, trophies } = response;
  if (typeof titleId !== "string" || !titleIdPattern.test(titleId) || !isLocalTrophyText(title, 256) || title.trim() === ""
    || !Array.isArray(trophies) || trophies.length === 0 || trophies.length > maxTrophySets * shadPs4TrophiesPerSet) return undefined;

  const rows: LocalTrophy<string>[] = [];
  const base: LocalTrophy<string>[] = [];
  const groups = new Map<string, TrophyGroup>();
  const ids = new Set<string>();
  const trophySets = new Set<string>();
  let baseSet: string | undefined;
  let baseTrophySetTitle: string | undefined;
  let platinumEarned = false;
  let totalIconBytes = 0;
  for (const raw of trophies) {
    if (!isLocalTrophyRecord(raw)) return undefined;
    const { id, groupId: rawGroupId, groupTitle, setTitle } = raw;
    if (typeof id !== "string" || ids.has(id) || readShadPs4TrophyId(id) === undefined
      || (rawGroupId !== undefined && !isIntegerInRange(rawGroupId, 0, 999))
      || (groupTitle !== undefined && !isLocalTrophyText(groupTitle, 256))
      || (setTitle !== undefined && !isLocalTrophyText(setTitle, 256))) return undefined;
    const parsed = parseLocalTrophy(raw, id, artworkPattern);
    if (parsed === undefined) return undefined;
    const { trophy, iconBytes } = parsed;
    ids.add(id);
    totalIconBytes += iconBytes;
    if (totalIconBytes > maxTotalIconBytes) return undefined;

    const setId = id.slice(0, 12);
    trophySets.add(setId);
    if (trophySets.size > maxTrophySets) return undefined;
    baseSet ??= setId;
    rows.push(trophy);
    const groupId = rawGroupId ?? baseGameGroupId;
    if (setId === baseSet && groupId === baseGameGroupId) {
      base.push(trophy);
      if (setTitle?.trim()) baseTrophySetTitle ??= setTitle;
      platinumEarned ||= trophy.unlocked && trophy.grade === "platinum";
      continue;
    }

    const groupKey = `${setId}:${groupId}`;
    const group = groups.get(groupKey);
    if (group !== undefined) group.trophies.push(trophy);
    else groups.set(groupKey, {
      ...(groupTitle ? { name: groupTitle } : setId === baseSet ? { groupId } : { name: setTitle || setId }),
      trophies: [trophy],
    });
  }
  return { titleId, title, trophies: rows, base, additional: [...groups.values()], baseTrophySetTitle, platinumEarned };
}
