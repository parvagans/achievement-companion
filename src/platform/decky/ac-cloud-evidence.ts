import { isGogProductId } from "../../providers/gog/model";
import { isPsnTitleId, isPsnTrophyId } from "../../providers/playstation/model";
import { readShadPs4TrophyId } from "../../providers/shadps4/trophies";
import { isXboxNetworkAchievementId, isXboxNetworkTitleId } from "../../providers/xbox-network/model";
import { isXeniaTitleId } from "../../providers/xenia/achievements";
import { cloudHistoryHash } from "./ac-history-db";

export type HistoryRow = { viewer: string; kind: string; key: string; observed: number; data: Record<string, unknown> };
export type CloudCatalogReference = { game: string; group: string; id: string };
export type CloudEvidence = {
  objective: string; game: string; source: "account" | "observed" | "local"; total: number; position: number;
  reference?: CloudCatalogReference;
};

const profileHash = /^[a-f0-9]{64}$/u;
const trophySet = /^NPWR\d{5}_\d{2}$/u;
const psnAccount = /^\d{1,20}$/u;
const raId = /^[1-9]\d{0,9}$/u;
const raAccount = /^[a-zA-Z0-9_-]{1,64}$/u;
const maxCount = 100_000;

export function isCloudCatalogId(value: unknown): value is string {
  return typeof value === "string" && value.length >= 1 && value.length <= 160
    && /^[A-Za-z0-9]/u.test(value) && !/[^A-Za-z0-9_.:-]|^[A-Za-z]:/u.test(value);
}

function identity(key: string) {
  try {
    const parts: unknown = JSON.parse(key);
    if (Array.isArray(parts) && parts.length === 6 && JSON.stringify(parts) === key
      && parts.every((part): part is string => typeof part === "string" && !!part.trim() && part.length <= 512)) return parts as string[];
  } catch { /* An unsupported history identity can still retain its private backup. */ }
  return undefined;
}

function providerSource(provider: string, account: string, mode: string, game: string, id: string, data: HistoryRow["data"]): CloudEvidence["source"] | undefined {
  if (data["source"] !== provider && !(provider === "retroachievements" && data["source"] === "pcsx2")) return;
  switch (provider) {
    case "retroachievements":
      if (!raId.test(game) || !raId.test(id) || account === "local" || !raAccount.test(account)
        || (mode !== "hardcore" && mode !== "softcore")) return;
      return data["source"] === "retroachievements" && data["origin"] === "live" ? "observed" : "local";
    case "psn": {
      const trophy = /^psn:(0|[1-9]\d*)$/u.exec(id)?.[1];
      if (!isPsnTitleId(game) || !psnAccount.test(account) || trophy === undefined || !isPsnTrophyId(Number(trophy))) return;
      break;
    }
    case "xbox-network": {
      const [, title, award] = id.split(":");
      if (!isXboxNetworkTitleId(game) || title !== game || !isXboxNetworkAchievementId(award)
        || id !== `xbox-network:${game}:${award}` || !/^[1-9]\d{0,19}$/u.test(account)
        || BigInt(account) > 0xffff_ffff_ffff_ffffn) return;
      break;
    }
    case "gog":
      if (!isGogProductId(game) || !isGogProductId(account) || !id.startsWith(`gog:${game}:`)
        || !/^[1-9]\d{0,31}$/u.test(id.slice(`gog:${game}:`.length))) return;
      return "local";
    case "xenia":
      if (!isXeniaTitleId(game) || !isXboxNetworkAchievementId(id)) return;
      return "local";
    case "rpcs3":
      if (!trophySet.test(game) || !profileHash.test(account) || !/^NPWR\d{5}_\d{2}:(0|[1-9]\d{0,2})$/u.test(id)) return;
      return "local";
    case "shadps4":
      if (!/^CUSA\d{5}$/u.test(game) || !profileHash.test(account) || !readShadPs4TrophyId(id)) return;
      return "local";
    default:
      return;
  }
  return data["origin"] === "live" ? "observed" : "local";
}

function progressCount(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= maxCount ? value : 0;
}

function matchesRevision(key: unknown, set: string, total: unknown) {
  if (typeof key !== "string") return false;
  try {
    const revision: unknown = JSON.parse(key);
    return Array.isArray(revision) && revision.length === 3 && JSON.stringify(revision) === key
      && revision[0] === set && revision[1] === (total ?? null) && (revision[2] === null || typeof revision[2] === "string");
  } catch { return false; }
}

export function cloudEvidence(viewer: string, owner: HistoryRow, fact: HistoryRow, confirmation?: HistoryRow): CloudEvidence | undefined {
  const [provider, account, mode, game, group, id] = identity(owner.key) ?? [];
  if (!provider || !account || !mode || !game || !group || !id || provider === "steam") return;
  const data = fact.data;
  const at = data["at"];
  const origin = data["origin"];
  const verification = data["verification"];
  const flags = data["flags"];
  const observed = data["observed"] ?? fact.observed;
  const ownerOrigin = owner.data["origin"];
  const set = JSON.stringify([provider, game, group]);
  if ((origin !== undefined && origin !== "live" && origin !== "refresh")
    || (ownerOrigin !== undefined && ownerOrigin !== "live" && ownerOrigin !== "refresh") || data["type"] !== "earned"
    || data["accuracy"] !== "provider" || (verification !== undefined && verification !== ""
      && verification !== "local" && verification !== "observed" && verification !== "provider_verified")
    || (flags !== undefined && (!Array.isArray(flags) || flags.length)) || typeof at !== "number" || !Number.isSafeInteger(at)
    || at <= 0 || typeof observed !== "number" || !Number.isSafeInteger(observed) || at > observed + 1500
    || at > fact.observed + 1500
    || data["provider"] !== provider || data["mode"] !== mode || data["appId"] !== owner.data["appId"]
    || !Number.isSafeInteger(data["appId"]) || Number(data["appId"]) <= 0 || Number(data["appId"]) > 0xffff_ffff
    || data["eventId"] !== fact.key || (data["identity"] !== undefined && data["identity"] !== owner.key)
    || data["account"] !== JSON.stringify([provider, account]) || data["release"] !== JSON.stringify([provider, game])
    || data["set"] !== set || !matchesRevision(data["revision"], set, data["total"])
    || data["achievement"] !== JSON.stringify([provider, game, group, id])) return;
  let source = providerSource(provider, account, mode, game, id, data);
  if (!source) return;
  const confirmed = confirmation?.data;
  const canConfirm = provider === "retroachievements" || provider === "psn" || provider === "xbox-network";
  if (verification === "provider_verified" && (!canConfirm || data["source"] !== provider || data["verifiedBy"] !== provider)) return;
  if (canConfirm && (verification === "provider_verified" || (confirmed?.["identity"] === owner.key
    && confirmed["eventId"] === fact.key && confirmed["verifiedBy"] === provider && confirmed["verification"] === "provider_verified"
    && Array.isArray(confirmed["flags"]) && !confirmed["flags"].length
    && Math.floor(Number(confirmed["at"]) / 1000) === Math.floor(at / 1000)))) source = "account";
  const total = progressCount(data["total"]);
  const position = progressCount(data["position"]);
  if ((data["total"] !== undefined && !total) || (data["position"] !== undefined && !position)
    || (total && position > total)) return;
  const gameParts = [viewer, provider, game, group];
  return {
    objective: cloudHistoryHash(JSON.stringify([...gameParts, id])), game: cloudHistoryHash(JSON.stringify(gameParts)), source, total, position,
    ...(isCloudCatalogId(game) && isCloudCatalogId(group) && isCloudCatalogId(id) ? { reference: { game, group, id } } : {}),
  };
}
