import { comparisonGamerscore, projectXboxNetworkAchievements } from "./providers/xbox-network/projection";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { readNativeSteamLocale } from "./native-localization";
import { readPsnBoundTitles } from "./providers/playstation/library";
import { readXboxNetworkBinding } from "./providers/xbox-network/library";
import type { NativeSteamAchievements } from "./decky-native-steam-achievement-types";
import { compareRows, type ComparisonAchievement, type ComparisonPlayer } from "./decky-comparison-model";

type Target = { provider: "psn" | "xbox-network"; account: string; games: { prefix: string; fields: Record<string, string> }[] };

function targetFor(provider: string | undefined, app: number, viewer: string): Target | undefined {
  if (provider === "xbox-network") {
    const title = readXboxNetworkBinding(app, viewer);
    if (title) return { provider, account: title.account, games: [
      { prefix: "xbox-network:" + title.id + ":", fields: { titleId: title.id } },
    ] };
  }
  if (provider === "psn") {
    const titles = readPsnBoundTitles(app, viewer);
    const account = titles[0]?.account;
    if (account && titles.every(item => item.account === account)) return {
      provider, account, games: titles.map(({ npwr, service }, index) => ({
        prefix: index ? "psn:" + service + ":" + npwr + ":" : "psn:", fields: { npwr, service },
      })),
    };
  }
  return undefined;
}

function record(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  throw Error("Invalid comparison data");
}

export function networkProgress(own: readonly ComparisonAchievement[], prefix: string, value: unknown) {
  if (!Array.isArray(value) || !value.length) throw Error("No shared progress");
  const entries = new Map<string, { earned: boolean; time: number }>();
  for (const raw of value) {
    const { id, earned, time } = record(raw);
    if (typeof id !== "string" || !/^\d+$/u.test(id) || entries.has(prefix + id) ||
        typeof earned !== "boolean" || typeof time !== "number" || !Number.isSafeInteger(time) || time < 0 || time > 253402300799) {
      throw Error("Incomplete comparison");
    }
    entries.set(prefix + id, { earned, time });
  }
  const matched = own.filter(row => row.strID.startsWith(prefix) && /^\d+$/u.test(row.strID.slice(prefix.length))).map(row => {
    const entry = entries.get(row.strID);
    if (!entry) throw Error("Incomplete comparison");
    entries.delete(row.strID);
    return { ...row, bAchieved: entry.earned, rtUnlocked: entry.earned ? entry.time : 0 };
  });
  if (entries.size) throw Error("Mismatched title");
  return matched;
}

export function networkComparison(provider: string | undefined, app: number, viewer: string, model: NativeSteamAchievements | undefined,
  readModel: () => NativeSteamAchievements | undefined = () => model) {
  if (!model?.nTotal) return undefined;
  const target = targetFor(provider, app, viewer);
  if (!target) return undefined;
  const { account, games } = target;
  const identity = JSON.stringify(target);
  const sameTitle = () => JSON.stringify(targetFor(provider, app, viewer)) === identity;
  function ownRows(snapshot: NativeSteamAchievements | undefined) {
    if (!snapshot?.nTotal) throw Error("No local progress");
    const rows = [...snapshot.vecHighlight, ...snapshot.vecAchievedHidden, ...snapshot.vecUnachieved];
    if (rows.length !== snapshot.nTotal) throw Error("Incomplete comparison");
    return rows.map(row => ({ ...row, points: comparisonGamerscore(row) }));
  }
  let candidates = new Map<string, ComparisonPlayer>();
  async function request(fields: Record<string, unknown>, signal: AbortSignal, valid: () => boolean) {
    if (signal.aborted || !valid() || !sameTitle()) throw Error("Session changed");
    const result = record(await callDeckyBackendMethod<unknown>(provider === "psn" ? "playstation_network" : "xbox_network", {
      viewer, account, language: readNativeSteamLocale(), ...fields,
    }));
    if (signal.aborted || !valid() || !sameTitle() || result["status"] !== "ok") throw Error("Comparison unavailable");
    return record(result["data"]);
  }
  let continuation: number | undefined;
  let hadFriends = false;
  async function friends(signal: AbortSignal, valid: () => boolean, more = false) {
    const list = new Map<string, ComparisonPlayer>(more ? candidates : []);
    let offset = more ? continuation ?? 0 : 0;
    let received = more && hadFriends;
    let resume: number | undefined;
    for (;;) {
      const { players, next, individual, received: count } = await request({ action: "friends", offset }, signal, valid);
      if (!Array.isArray(players)) throw Error("Friends unavailable");
      if (typeof count === "number" && count > 0) received = true;
      for (const row of players) {
        const { id, name } = record(row);
        if (typeof id === "string" && /^\d{1,20}$/u.test(id) && id !== account && typeof name === "string" && name.trim()) {
          list.set(id, { id, name });
        }
      }
      if (next == null) break;
      if (typeof next !== "number" || !Number.isInteger(next) || next <= offset || next >= 10000) throw Error("Bad page");
      if (provider === "psn" && individual === true) {
        resume = next;
        break;
      }
      offset = next;
    }
    continuation = resume;
    hadFriends = received;
    candidates = list;
    return Array.from(list.values());
  }
  async function compare(player: ComparisonPlayer, signal: AbortSignal, valid: () => boolean) {
    if (candidates.get(player.id)?.name !== player.name) throw Error("Comparison unavailable");
    const replies: { prefix: string; progress: unknown }[] = [];
    for (const { prefix, fields } of games) {
      const reply = await request({ action: "compare", peer: player.id, ...fields }, signal, valid);
      replies.push({ prefix, progress: reply["progress"] });
    }
    // The overlay refreshes while the picker is open. Use the latest projection
    // for the original account and bound title, including newly earned rows.
    let own = ownRows(readModel());
    const progress = replies[0]?.progress;
    if (provider === "xbox-network" && Array.isArray(progress) && progress.length > own.length) {
      const title = readXboxNetworkBinding(app, viewer);
      if (!title?.legacy || !sameTitle()) throw Error("Mismatched title");
      // The 360 endpoint can omit locked rows. Request the viewer's full
      // title independently. Never infer their state from another player's list.
      const full = await request({ action: "achievements", titleId: title.id, legacy: false }, signal, valid);
      const projection = projectXboxNetworkAchievements(full, title);
      const verified = ownRows(projection?.model);
      own = ownRows(readModel());
      const byId = new Map(verified.map(row => [row.strID, row]));
      if (own.some(row => byId.get(row.strID)?.bAchieved !== row.bAchieved)) throw Error("Inconsistent title");
      own = verified;
    }
    if (!sameTitle() || !valid() || signal.aborted) throw Error("Session changed");
    const other = replies.flatMap(({ prefix, progress }) => networkProgress(own, prefix, progress));
    // Only the local projection supplies names, art and spoiler visibility.
    const result = compareRows(own, other, false);
    return provider === "xbox-network" && own.some(row => row.points === undefined) ? { ...result, possible: 0 } : result;
  }
  // The Xbox 360 legacy endpoint can omit locked achievements. Require a
  // complete, consistent title before offering an AC snapshot of those rows.
  async function completeXbox(signal: AbortSignal, valid: () => boolean) {
    const title = readXboxNetworkBinding(app, viewer);
    if (!title || !sameTitle()) throw Error("Title changed");
    const data = title.legacy && title.totalAchievements !== readModel()?.nTotal
      ? await request({ action: "achievements", titleId: title.id, legacy: false }, signal, valid) : undefined;
    const snapshot = readModel();
    const current = ownRows(snapshot);
    if (!valid() || !sameTitle() || signal.aborted || current.some(row => !row.strID.startsWith("xbox-network:" + title.id + ":"))
      || current.filter(row => row.bAchieved).length !== snapshot?.nAchieved) throw Error("Incomplete Xbox progress");
    const rows = data ? ownRows(projectXboxNetworkAchievements(data, title)?.model) : current;
    const byId = new Map(rows.map(row => [row.strID, row]));
    if ((title.totalAchievements !== undefined && rows.length !== title.totalAchievements)
      || current.some(row => byId.get(row.strID)?.bAchieved !== row.bAchieved)) throw Error("Incomplete Xbox progress");
    return { title: title.id, rows };
  }
  return { provider, friends, compare, sameTitle, completeXbox, psnBase: games[0]?.fields,
    hasMore: () => continuation !== undefined, hadFriends: () => hadFriends };
}
