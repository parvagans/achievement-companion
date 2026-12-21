import type { GameFacts } from "./decky-game-info-catalog";
import type { NativeSteamLocale } from "./native-localization";

type Entry = Pick<GameFacts, "description" | "story" | "gameplay" | "edition" | "genre"> & { readonly revision?: number };
export type GameInfoPack = Record<string, Entry>;

// Rollup fills in content-addressed Decky asset URLs. No external translation service.
declare const __AC_GAME_INFO_URLS__: Record<NativeSteamLocale, readonly string[]>;
let current: { url: string; request: Promise<GameInfoPack> } | undefined;

export async function decodeGameInfoPack(response: Response): Promise<GameInfoPack> {
  if (!response.ok || !response.body) throw new Error("Missing Game Info language pack");
  return new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).json();
}

export function packIndex(id: string | undefined, count: number) {
  return id && /^Q[1-9]\d{0,14}$/u.test(id) ? Number(id.slice(1)) % count : 0;
}

export function loadGameInfoPack(locale: NativeSteamLocale, id?: string) {
  const urls = __AC_GAME_INFO_URLS__[locale];
  const url = urls[packIndex(id, urls.length)];
  if (!url) return Promise.reject(new Error("Missing Game Info URL"));
  if (current?.url === url) return current.request;
  const request = fetch(url, { credentials: "omit", signal: AbortSignal.timeout(6000) })
    .then(decodeGameInfoPack);
  current = { url, request };
  void request.catch(() => { if (current?.request === request) current = undefined; });
  return request;
}

export function readPackCopy(pack: GameInfoPack | undefined, id?: string, edition?: string) {
  const local = edition ? pack?.[edition] : undefined;
  const wiki = id ? pack?.[id] : undefined;
  return { local, wiki, url: wiki?.revision && Number.isSafeInteger(wiki.revision)
    ? "https://en.wikipedia.org/w/index.php?oldid=" + wiki.revision : undefined };
}
