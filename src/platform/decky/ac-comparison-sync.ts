import type { NativeSteamMessage } from "./native-localization";
import type { LocalComparisonSet } from "./ac-comparison-set";
import { comparisonSyncEnabled, subscribeCloudAccess } from "./ac-cloud-sync";
import { rememberSet } from "./ac-matchup";
import { requestComparison } from "./ac-cloud-comparison";

export const errors = { missing: "acCmpMissing", disabled: "acCmpDisabled", unavailable: "acCmpUnavailable",
  limited: "acCmpLimited" } as const;
export function titles(viewer: string): Record<string,string> {
  try { return JSON.parse(localStorage.getItem("ac-race-games-"+viewer) ?? "{}") ?? {}; } catch { return {}; }
}
export function rememberRaceGame(viewer: string, key: string, title?: string) {
  if (!title) return;
  try {
    const cache=titles(viewer);
    delete cache[key];
    cache[key]=title.slice(0,100);
    localStorage.setItem("ac-race-games-"+viewer,JSON.stringify(cache));
  } catch { /* An unavailable local label never prevents a match. */ }
}

const sent = new Map<string, { bits: string; until: number }>();
subscribeCloudAccess(viewer => {
  for (const slot of sent.keys()) if (slot.startsWith(viewer + ":")) sent.delete(slot);
});

// Only keep the in-flight write. No comparison rows or peer results are persisted locally.
const publishing = new Map<string, { bits: string; done: Promise<NativeSteamMessage | undefined> }>();
async function publishOne(viewer: string, set: LocalComparisonSet, valid: () => boolean) {
  rememberSet(viewer, set);
  const { key, total, bits } = set;
  const slot = viewer + ":" + key;
  const prior = publishing.get(slot);
  if (prior?.bits === bits) return prior.done;
  const done = (async (): Promise<NativeSteamMessage | undefined> => {
    if (prior) await prior.done.catch(() => undefined);
    if (!await comparisonSyncEnabled(viewer) || !valid()) return "acCmpDisabled";
    const response = await requestComparison(viewer, { action: "publish", key, total, bits });
    if ("updated" in response && valid()) {
      sent.delete(slot);
      sent.set(slot, { bits, until: Date.now() + 300_000 });
      if (sent.size > 128) sent.delete(sent.keys().next().value!);
    }
    if ("reason" in response) return errors[response.reason];
    return "updated" in response ? undefined : "acCmpUnavailable";
  })();
  sent.delete(slot);
  publishing.set(slot, { bits, done });
  try { return await done; }
  finally { if (publishing.get(slot)?.done === done) publishing.delete(slot); }
}

export async function publish(viewer: string, set: LocalComparisonSet, valid: () => boolean) {
  const error = await publishOne(viewer, set, valid);
  if (!error && set.alternatives && valid()) {
    // A missing optional mode must not prevent a match on the selected set.
    await Promise.allSettled(set.alternatives.map(other => publishOne(viewer, other, valid)));
  }
  return error;
}

// Reuse the interactive writer so an older upload cannot finish after a reset.
export function syncComparison(viewer: string, game: string | undefined, valid: () => boolean,
  read: () => LocalComparisonSet | Promise<LocalComparisonSet>) {
  return (async () => {
    if (!viewer || !valid() || !await comparisonSyncEnabled(viewer) || !valid()) return;
    const set = await read();
    if (!valid()) return;
    for (const item of [set, ...set.alternatives ?? []]) {
      const slot = viewer + ":" + item.key;
      const last = sent.get(slot);
      if (!valid()) return;
      if (last?.bits === item.bits && last.until > Date.now()) continue;
      rememberRaceGame(viewer, item.key, game);
      await publishOne(viewer, item, valid);
      if (!valid()) return;
    }
  })().catch(() => { /* An incomplete or offline set can retry on the next refresh. */ });
}
