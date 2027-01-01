import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { getNativeSteamAchievementArtworkSources } from "../../providers/steam/artwork";

const images = new Map<string, { expires: number; source?: string | undefined }>();
const pending = new Map<string, Promise<string | undefined>>();
const queue: (() => void)[] = [];
let running = 0;
let bytes = 0;
const budget = 3 * 1024 * 1024;

export function awardImageSources(provider: string, app: string | undefined, ...icons: (string | undefined)[]) {
  const sources = new Set<string>();
  for (const icon of icons) {
    if (!icon) continue;
    if (provider === "steam" && app && /^[1-9]\d{0,9}$/.test(app)) {
      for (const source of getNativeSteamAchievementArtworkSources(Number(app), icon)) sources.add(source);
    } else sources.add(icon);
  }
  return [...sources];
}

export async function fallbackAwardImages(provider: string, sources: readonly string[]): Promise<string | undefined> {
  for (const source of new Set(sources)) {
    const inline = await fallbackAwardImage(provider, source);
    if (inline) return inline;
  }
  return undefined;
}

function runNext() {
  while (running < 4 && queue.length) queue.shift()?.();
}

// The UI calls this only after the native cache and normal image sources fail.
// Do not forward local paths, private query strings or inline images to the backend.
export function fallbackAwardImage(provider: string, icon: string): Promise<string | undefined> {
  if (icon.length > 2048 || !icon.startsWith("https://") || /[?#@]/u.test(icon)
    || icon.startsWith("https://steamloopback.host/")) return Promise.resolve(undefined);
  const key = provider + ":" + icon;
  const cached = images.get(key);
  if (cached && cached.expires > Date.now()) return Promise.resolve(cached.source);
  const existing = pending.get(key);
  if (existing) return existing;
  if (pending.size >= 128) return Promise.resolve(undefined);
  const request = new Promise<string | undefined>(resolve => {
    queue.push(() => {
      running++;
      void callDeckyBackendMethod<unknown>("ac_award_artwork", provider, icon)
        .then(value => {
          const source = typeof value === "string" && value.length <= 175000
            && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/u.test(value) ? value : undefined;
          bytes -= images.get(key)?.source?.length ?? 0;
          images.delete(key);
          bytes += source?.length ?? 0;
          images.set(key, { source, expires: Date.now() + (source ? 3600000 : 90000) });
          while (images.size > 192 || bytes > budget) {
            const oldest = images.keys().next().value;
            if (oldest === undefined) break;
            bytes -= images.get(oldest)?.source?.length ?? 0;
            images.delete(oldest);
          }
          resolve(source);
        })
        .catch(() => resolve(undefined))
        .finally(() => { pending.delete(key); running--; runNext(); });
    });
  });
  pending.set(key, request);
  runNext();
  return request;
}
