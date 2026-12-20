import { useEffect, useState } from "react";

import { readNativeSteamLocale } from "./native-localization";
import type { GameFacts } from "./decky-game-info-catalog";

interface SteamStoreGame extends GameFacts { readonly header?: string | undefined }
const storeRequests = new Map<string, Promise<SteamStoreGame | undefined>>();

export function readPublicStoreText(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const cleaned = value.replace(/<[^>]*>/gu, "").replace(/&amp;/gu, "&").replace(/&#39;/gu, "'").trim();
  return cleaned ? cleaned.slice(0, 1200) : undefined;
}

function formatStoreArray(value: unknown): string | undefined {
  return Array.isArray(value) ? value.slice(0, 5).map(readPublicStoreText).filter(Boolean).join(", ") || undefined : undefined;
}

export function loadSteamStoreGameInfo(appId: number, locale = readNativeSteamLocale()): Promise<SteamStoreGame | undefined> {
  const language = { en: "english", de: "german", pl: "polish", es: "spanish", ru: "russian" }[locale];
  const key = appId + ":" + language;
  const existing = storeRequests.get(key);
  if (existing !== undefined) return existing;
  const request = fetch(`https://store.steampowered.com/api/appdetails?appids=${appId}&l=${language}`, { credentials: "omit", signal: AbortSignal.timeout(6000) })
    .then((response) => response.ok ? response.json() as Promise<unknown> : undefined)
    .then((payload) => {
      const entry = (payload as Record<string, { success?: unknown; data?: Record<string, unknown> }> | undefined)?.[String(appId)];
      const data = entry?.success === true ? entry.data : undefined;
      if (data === undefined) return undefined;
      let header: string | undefined;
      try {
        const url = new URL(String(data["header_image"]));
        if (url.protocol === "https:" && (url.hostname === "steamstatic.com" || url.hostname.endsWith(".steamstatic.com"))) header = url.href;
      } catch { /* The game details remain usable without a store banner. */ }
      const release = data["release_date"] as { readonly date?: unknown } | undefined;
      const genres = Array.isArray(data["genres"]) ? data["genres"].map(genre => genre?.description) : undefined;
      const review = data["metacritic"] as { readonly score?: unknown; readonly url?: unknown } | undefined;
      const score = review?.score;
      let metascore: GameFacts["metascore"];
      if (typeof score === "number" && Number.isInteger(score) && score >= 0 && score <= 100 && typeof review?.url === "string") {
        try {
          const link = new URL(review.url);
          if (link.protocol === "https:" && ["www.metacritic.com", "metacritic.com"].includes(link.hostname)
            && !link.username && !link.password && link.pathname.startsWith("/game/")) metascore = { score, url: link.href };
        } catch { /* Continue without the external score. */ }
      }
      return { header, metascore, sourceUrl: `https://store.steampowered.com/app/${appId}/`, description: readPublicStoreText(data["short_description"]), releaseDate: readPublicStoreText(release?.date),
        developer: formatStoreArray(data["developers"]), publisher: formatStoreArray(data["publishers"]), genre: formatStoreArray(genres) };
    })
    .catch(() => undefined);
  if (storeRequests.size >= 64) storeRequests.delete(storeRequests.keys().next().value!);
  storeRequests.set(key, request);
  return request;
}

export async function loadSteamStoreHeaderArtwork(appId: number): Promise<string | undefined> {
  return (await loadSteamStoreGameInfo(appId))?.header;
}

/** Resolves Steam's newer, hashed store header when the legacy header URL is absent. */
export function useSteamStoreHeaderArtwork(appId: number | undefined): string | undefined {
  const [artwork, setArtwork] = useState<{ appId: number; url: string } | undefined>(undefined);
  useEffect(() => {
    if (appId === undefined || !Number.isSafeInteger(appId) || appId <= 0) return;
    let active = true;
    void loadSteamStoreHeaderArtwork(appId).then((url) => {
      if (active && url !== undefined) setArtwork({ appId, url });
    });
    return () => { active = false; };
  }, [appId]);
  return artwork !== undefined && artwork.appId === appId ? artwork.url : undefined;
}
