import { isPsnTitleId } from "../../providers/playstation/model";
import { readNativeSteamLocale } from "./native-localization";
import { getNativeSteamAchievementArtworkSources, normalizeSteamArtworkUrl } from "../../providers/steam/artwork";
import { cloudOwnerKey, openLedger } from "./ac-history-db";
import type { HistoryRow } from "./ac-cloud-evidence";
import { catalogDisplayIcon, type CatalogDisplay } from "./ac-cloud-catalog";
import { trophyLibrary, trophyRate } from "./ac-matchup";
import { loadDeckyGameDetailState } from "./decky-app-services";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { readDeckyCompactGameState, readDeckyCompactRecommendationGameState, readDeckyCompactSteamActivityState } from "./decky-compact-session-resources";
import { steamRows } from "./decky-comparison-model";
import { readNativeHiddenAchievementDetails } from "./decky-native-hidden-achievement-data";
import { globalPercentage, NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "./decky-native-steam-achievement-conversion";
import { readDeckyNativeSteamAchievementSchema } from "./decky-native-steam-achievements";
import { readDeckySteamAchievementSchemaCache } from "./providers/steam/config";
import { readDeckySteamGameDetailState } from "./decky-steam-game-detail-cache";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { readGogLibrary } from "./providers/gog/library";
import { readPsnLibrary, readSavedPsnProgress } from "./providers/playstation/library";
import { readDeckyRpcs3LibraryProjection } from "./providers/rpcs3/library-projection";
import { readDeckyShadPs4LibraryProjection } from "./providers/shadps4/library";
import { readSavedXboxNetworkProgress, readXboxNetworkLibrary } from "./providers/xbox-network/library";
import { readDeckyXeniaLibraryProjection } from "./providers/xenia/library-projection";

export type SprintUnlock = {
  provider: string;
  game?: string;
  achievement?: string;
  steamArt?: string;
  steamName?: string;
  steamGame?: string;
  steamDescription?: string;
  psnDisplay?: CatalogDisplay;
  display?: CatalogDisplay;
  at?: number;
  hash?: string | null;
};

export type SprintAward = {
  game?: string | undefined;
  name?: string | undefined;
  description?: string | undefined;
  icon?: string | undefined;
  backupIcon?: string | undefined;
  rate?: number | undefined;
  first?: boolean | undefined;
  completed?: boolean | undefined;
};
type LedgerAward = SprintAward & { appId?: number; id?: string; externalId?: string };
type SteamRuntime = {
  SteamClient?: { Apps?: { GetMyAchievementsForApp?(id: string): Promise<Parameters<typeof steamRows>[0]> } };
};

function read<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function ledgerAward(db: IDBDatabase, viewer: string, item: SprintUnlock) {
  const tx = db.transaction(["ac_history", "ac_integrity", "unlocks"]);
  const records = tx.objectStore("ac_history");
  const history = (kind: string, key: string) => read(records.get([viewer, kind, key])) as Promise<HistoryRow | undefined>;
  const integrity = item.hash && await read(tx.objectStore("ac_integrity").index("cloudKey").get([viewer, item.hash]));
  const key = integrity && cloudOwnerKey(integrity.id);
  const owner = key ? await history("unlocks", key) : undefined;
  const eventId = owner?.data["eventId"];
  if (owner?.data["earned"] === true && typeof eventId === "string") {
    const fact = await history("unlock_events", eventId);
    const release = fact?.data["release"];
    const achievement = fact?.data["achievement"];
    const appId = fact?.data["appId"];
    if (fact?.data["provider"] === item.provider && typeof release === "string" && typeof achievement === "string"
      && typeof appId === "number") {
      const [game, award, summary, first] = await Promise.all([
        history("game_releases", release),
        history("achievements", achievement),
        read(tx.objectStore("unlocks").get([viewer, item.provider, appId, eventId])),
        history("milestones", eventId + ":first:1"),
      ]);
      const id = award?.data["id"];
      const earnedRate = fact.data["rate"] as { rate?: unknown } | undefined;
      return {
        appId, ...(typeof id === "string" && { id }),
        ...(typeof game?.data["externalId"] === "string" && { externalId: game.data["externalId"] }),
        game: summary?.game ?? game?.data["game"],
        name: summary?.title ?? award?.data["title"],
        description: descriptionText(award?.data["description"]),
        rate: trophyRate(earnedRate?.rate) ?? trophyRate(owner.data["latestRate"]),
        first: first?.data["definition"] === "first:1",
        completed: summary?.completed === true,
      } as LedgerAward;
    }
  }

  // Older records may only have a summary. Use its date only when that
  // second identifies one local award for this provider.
  if (!item.at || item.achievement) return;
  const start = Math.floor(item.at / 1000) * 1000;
  const matches = (await read(tx.objectStore("unlocks").index("sessionDate")
    .getAll(IDBKeyRange.bound([viewer, start], [viewer, start + 1000], false, true))))
    .filter(row => row.provider === item.provider);
  if (matches.length !== 1) return;
  const summary = matches[0];
  const [fact, first] = await Promise.all([
    history("unlock_events", summary.id),
    history("milestones", summary.id + ":first:1"),
  ]);
  const award = typeof fact?.data["achievement"] === "string" ? await history("achievements", fact.data["achievement"]) : undefined;
  const id = award?.data["id"];
  return { appId: summary.appId, ...(typeof id === "string" && { id }), name: summary.title,
    game: summary.game, description: descriptionText(award?.data["description"]), rate: trophyRate(summary.rate),
    first: first?.data["definition"] === "first:1", completed: summary.completed === true } as LedgerAward;
}

function localProjection(provider: string, appId: number, viewer: string) {
  switch (provider) {
    case "gog": return readGogLibrary(appId);
    case "psn": return readPsnLibrary(appId) ?? readSavedPsnProgress(appId, viewer);
    case "rpcs3": return readDeckyRpcs3LibraryProjection(appId);
    case "shadps4": return readDeckyShadPs4LibraryProjection(appId);
    case "xbox-network": return readXboxNetworkLibrary(appId) ?? readSavedXboxNetworkProgress(appId, viewer);
    case "xenia": return readDeckyXeniaLibraryProjection(appId);
  }
}

function providerRow(provider: string, game: string | undefined, id: string, appId: number, viewer: string) {
  const projection = localProjection(provider, appId, viewer);
  if (!projection) return;
  const titleId = "titleId" in projection ? projection.titleId : projection.setId;
  const matches = (rowId: string) => rowId === id || (provider !== "psn" && rowId === provider + ":" + id)
    || (provider === "xenia" && rowId === "xenia:" + titleId + ":" + id)
    || (provider === "psn" && typeof game === "string" && /^psn:\d+$/.test(id)
      && rowId.endsWith(":" + game + ":" + id.slice(4)));
  const { model } = projection;
  const row = [...model.vecHighlight, ...model.vecAchievedHidden, ...model.vecUnachieved].find(row => matches(row.strID)
    && (game === undefined || game === titleId || row.strID.startsWith(provider + ":" + game + ":")
      || row.strID.includes(":" + game + ":")));
  if (!row) return;
  const details = readNativeHiddenAchievementDetails(row);
  return {
    game: "title" in projection ? projection.title : undefined,
    name: details?.title ?? (!row.bHidden || row.bAchieved ? row.strName : undefined),
    description: !row.bHidden || row.bAchieved ? descriptionText(row.strDescription) : undefined,
    icon: details?.artwork ?? (row.strImage !== NATIVE_HIDDEN_ACHIEVEMENT_ICON ? row.strImage : undefined),
    rate: trophyRate(row.flAchieved),
  };
}

function descriptionText(value: unknown) {
  return typeof value === "string" ? value.trim().slice(0, 800) || undefined : undefined;
}

function psnAwardMetadata(display: CatalogDisplay | undefined): SprintAward | undefined {
  if (!display) return;
  return { name: descriptionText(display.name), game: descriptionText(display.game),
    description: descriptionText(display.description), icon: catalogDisplayIcon("psn", display.icon),
    rate: trophyRate(display.rate) };
}

export function needsPsnAwardMetadata(award: SprintAward): boolean {
  return !award.name || !award.game || !award.description || !award.icon || award.rate === undefined;
}

function steamPublicArt(game: string, value: string | undefined) {
  if (!value || value.length > 1024) return;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.port || url.username || url.password || url.search || url.hash
      || !/(^|\.)(steamstatic\.com|steampowered\.com|steamcontent\.com|steamcommunity\.com)$/.test(url.hostname)
        && url.hostname !== "steamcdn-a.akamaihd.net" && url.hostname !== "steamcommunity-a.akamaihd.net"
      || !/^\/(steamcommunity\/public\/images|images)\/apps\/[1-9]\d{0,9}\/[a-zA-Z0-9_-]{1,160}\.(jpg|jpeg|png|webp)$/.test(url.pathname)
      || url.pathname.split("/").at(-2) !== game) return;
    return url.href;
  } catch { return; }
}

function steamNativeSchemaAward(appId: number, id: string, schema: unknown) {
  type SteamRow = { api_name?: string; name?: string; description?: string; hidden?: boolean; icon_achieved?: string; archived?: boolean };
  type Group = { archived?: boolean; developeronly?: boolean; achievements?: readonly SteamRow[] };
  const groups = (schema as { groups?: readonly Group[] } | undefined)?.groups;
  if (!Array.isArray(groups)) return;
  for (const group of groups as readonly Group[]) {
    if (group?.archived || group?.developeronly || !Array.isArray(group?.achievements)) continue;
    const achievement = group.achievements.find(row => row?.api_name === id && !row.archived);
    if (achievement) return { name: achievement.name, description: achievement.hidden ? undefined : descriptionText(achievement.description),
      icon: getNativeSteamAchievementArtworkSources(appId, achievement.icon_achieved).at(-1) };
  }
}

function steamAwardArt(achievement: { fullBadgeImageUrl?: string; badgeImageUrl?: string; isUnlocked: boolean } | undefined) {
  return achievement?.fullBadgeImageUrl || (achievement?.isUnlocked ? achievement.badgeImageUrl : undefined);
}

export async function resolveSprintAwards(viewer: string, items: SprintUnlock[], self: boolean,
  active: () => boolean, publish: (index: number, award: SprintAward) => void,
  existingAwards: readonly (SprintAward | undefined)[] = []) {
  const current = () => active() && readDeckySteamShortcutViewer() === viewer;
  const library = trophyLibrary("en");
  const db = self && typeof indexedDB !== "undefined" ? await openLedger().catch(() => undefined) : undefined;
  let ledger: (LedgerAward | undefined)[] = [];
  try {
    if (db) ledger = await Promise.all(items.map((item, index) => {
      if (existingAwards[index]) return undefined;
      const unique = item.hash || item.at === undefined || items.filter(row => row.provider === item.provider
        && row.at !== undefined && Math.floor(row.at / 1000) === Math.floor(item.at! / 1000)).length === 1;
      return unique ? ledgerAward(db, viewer, item).catch(() => undefined) : undefined;
    }));
  } finally { db?.close(); }

  const steam = new Map<number, Promise<ReturnType<typeof steamRows> | undefined>>();
  const schemas = new Map<number, unknown>();
  const catalogs = new Map<string, ReturnType<typeof loadDeckyGameDetailState>>();
  const rates = new Map<number, Promise<Record<string, number> | undefined>>();
  const missingPsn = new Map<string, { index: number; id: string; award: SprintAward }[]>();
  const activity = self ? readDeckyCompactSteamActivityState()?.data : undefined;
  const recent = activity?.profile.identity.accountId === viewer ? activity.entries : [];
  for (const [index, item] of items.entries()) {
    if (!current()) break;
    if (existingAwards[index]) continue;
    const local = ledger[index];
    const provider = item.provider === "ra" ? "retroachievements" : item.provider;
    const second = item.at === undefined ? undefined : Math.floor(item.at / 1000);
    const candidates = provider === "steam" && !item.game && !local?.id && second !== undefined
      && items.filter(row => row.provider === item.provider && row.at !== undefined && Math.floor(row.at / 1000) === second).length === 1
      ? recent.filter(row => row.unlockedAt !== undefined && Math.floor(row.unlockedAt / 1000) === second) : [];
    const cached = candidates.length === 1 ? candidates[0] : undefined;
    const localGame = provider === "retroachievements" && local?.externalId && /^[1-9]\d{0,9}$/.test(local.externalId)
      ? local.externalId : provider === "steam" && local?.appId ? String(local.appId) : undefined;
    const game = item.game ?? cached?.game.gameId ?? localGame;
    const id = item.achievement ?? local?.id ?? cached?.achievement.achievementId;
    const shared = provider !== "steam" ? item.display ?? (provider === "psn" ? item.psnDisplay : undefined) : undefined;
    const sharedAward = shared ? { game: descriptionText(shared.game), name: descriptionText(shared.name),
      description: descriptionText(shared.description), icon: catalogDisplayIcon(provider, shared.icon),
      rate: trophyRate(shared.rate) } : undefined;
    const steamGame = provider === "steam" ? item.steamGame?.trim() : undefined;
    const steamDescription = provider === "steam" ? descriptionText(item.steamDescription) : undefined;
    let metadata: SprintAward | undefined = cached ? { game: cached.game.title, name: cached.achievement.title,
      description: descriptionText(cached.achievement.description),
      icon: cached.achievement.badgeImageUrl, rate: trophyRate(Number(cached.achievement.metrics.find(metric =>
        metric.key === "global-percent")?.value)) } : sharedAward;
    if (id && game && (provider === "steam" || provider === "retroachievements")) {
      const appId = Number(game);
      if (provider === "steam" && /^[1-9]\d{0,9}$/.test(game) && appId <= 0xffffffff) {
        if (!schemas.has(appId)) schemas.set(appId, readDeckyNativeSteamAchievementSchema(appId));
        const schema = steamNativeSchemaAward(appId, id, schemas.get(appId));
        const savedSchema = readDeckySteamAchievementSchemaCache(viewer, appId)?.find(row => row.name === id);
        const canonicalArt = steamPublicArt(game, item.steamArt) || schema?.icon || normalizeSteamArtworkUrl(savedSchema?.icon, appId);
        const publicName = item.steamName?.trim();
        const schemaName = schema?.name || savedSchema?.displayName;
        const provisionalName = schemaName || publicName;
        const libraryTitle = library.find(app => app.id === appId)?.name;
        if (provisionalName && canonicalArt) publish(index, { name: provisionalName, icon: canonicalArt, game: libraryTitle || local?.game || steamGame,
          description: schema?.description || local?.description || steamDescription,
          rate: local?.rate, ...(local?.first && { first: true }), completed: local?.completed });
        let request = steam.get(appId);
        if (!request) {
          const apps = (globalThis as SteamRuntime).SteamClient?.Apps;
          request = Promise.resolve().then(() => apps?.GetMyAchievementsForApp?.(game)).then(response =>
            response && steamRows(response)).catch(() => undefined);
          steam.set(appId, request);
        }
        const row = (await request)?.find(row => row.strID === id);
        const visible = row && (!row.bHidden || row.bAchieved);
        const nativeName = visible && row.strName !== id ? row.strName : undefined;
        metadata = {
          name: schema?.name || nativeName || savedSchema?.displayName || metadata?.name || publicName,
          description: schema?.description || (visible ? descriptionText(row.strDescription) : undefined)
            || (savedSchema?.hidden ? undefined : descriptionText(savedSchema?.description)) || metadata?.description || steamDescription,
          icon: canonicalArt || (row?.bAchieved ? row.strImage : undefined) || metadata?.icon,
          rate: trophyRate(row?.flAchieved) ?? metadata?.rate,
          game: libraryTitle || metadata?.game || local?.game || steamGame,
        };
      }
      if (!current()) break;
      if (!metadata?.name || !metadata?.icon || !metadata?.game || !metadata.description
        || (provider !== "steam" && !sharedAward?.name && metadata.rate === undefined)) {
        const cache = readDeckyCompactGameState(provider, game)
          ?? (provider === "steam" ? readDeckySteamGameDetailState(game) : readDeckyCompactRecommendationGameState(game));
        let request = catalogs.get(provider + ":" + game);
        if (!request && !cache?.data) {
          request = loadDeckyGameDetailState(provider, game, { forceRefresh: false, recommendationOnly: true, entryPoint: "weekend-sprint", publishCloud: false });
          catalogs.set(provider + ":" + game, request);
        }
        const detail = cache?.data ?? (await request?.catch(() => undefined))?.data;
        const row = detail?.achievements.find(achievement => achievement.achievementId === id);
        const total = Number(detail?.game.metrics.find(metric => metric.key === "total-players")?.value);
        const rate = row && (provider === "retroachievements" ? globalPercentage(row, "both", total)
          : Number(row.metrics.find(metric => metric.key === "global-percent")?.value));
        const hidden = row?.metrics.some(metric => metric.key === "hidden" && metric.value === "Yes");
        metadata = { game: metadata?.game || detail?.game.title, name: metadata?.name || row?.title,
          description: metadata?.description || (row?.isUnlocked || !hidden ? descriptionText(row?.description) : undefined),
          icon: metadata?.icon || (provider === "steam" ? steamAwardArt(row) : catalogDisplayIcon(provider, row?.badgeImageUrl)), rate: metadata?.rate ?? trophyRate(rate) };
      }
      if (current() && provider === "steam" && /^[1-9]\d{0,9}$/.test(game) && appId <= 0xffffffff
        && local?.rate === undefined && metadata?.rate === undefined) {
        let request = rates.get(appId);
        if (!request) {
          request = callDeckyBackendMethod<Record<string, number>>("ac_steam_trophy_rates", appId).catch(() => undefined);
          rates.set(appId, request);
        }
        metadata = { ...metadata, rate: trophyRate((await request)?.[id]) };
      }
    } else if (id) {
      const candidates = local?.appId ? [local.appId] : library.map(app => app.id);
      for (const appId of candidates) {
        const localRow = providerRow(provider, game, id, appId, viewer);
        if (localRow) {
          metadata = provider === "psn" && sharedAward ? {
            name: sharedAward.name || localRow.name,
            game: sharedAward.game || localRow.game,
            description: sharedAward.description || localRow.description,
            icon: localRow.icon || sharedAward.icon,
            rate: localRow.rate ?? sharedAward.rate,
          } : localRow;
          break;
        }
      }
    }
    const icon = metadata?.icon || local?.icon || sharedAward?.icon;
    const backupIcon = [sharedAward?.icon, local?.icon, provider === "steam" && game ? steamPublicArt(game, item.steamArt) : undefined]
      .find(source => source && source !== icon);
    const award = { game: metadata?.game || local?.game || steamGame || sharedAward?.game,
      name: metadata?.name || local?.name || sharedAward?.name,
      description: metadata?.description || local?.description || steamDescription || sharedAward?.description,
      icon, ...(backupIcon && { backupIcon }),
      rate: local?.rate ?? metadata?.rate ?? sharedAward?.rate, ...(local?.first && { first: true }),
      completed: local?.completed };
    if (!current()) break;
    if (provider === "psn" && needsPsnAwardMetadata(award)
      && isPsnTitleId(game) && id && /^psn:(?:0|[1-9][0-9]{0,9})$/u.test(id)) {
      const queued = missingPsn.get(game) ?? [];
      queued.push({ index, id, award });
      missingPsn.set(game, queued);
      // Show existing details while missing fields are looked up.
      if (award.name) publish(index, award);
    } else publish(index, award);
  }

  if (!missingPsn.size) return;
  const locale = readNativeSteamLocale();
  const sets = [...missingPsn];
  for (let offset = 0; offset < sets.length && current(); offset += 3) {
    await Promise.all(sets.slice(offset, offset + 3).map(async ([game, entries]) => {
      const catalog = await callDeckyBackendMethod<Record<string, CatalogDisplay>>("ac_psn_catalog", game, locale)
        .catch(() => undefined);
      if (!current()) return;
      for (const { index, id, award } of entries) {
        const fallback = psnAwardMetadata(catalog?.[id]);
        publish(index, { ...award, name: award.name || fallback?.name, game: award.game || fallback?.game,
          description: award.description || fallback?.description, icon: award.icon || fallback?.icon,
          rate: award.rate ?? fallback?.rate });
      }
    }));
  }
}
