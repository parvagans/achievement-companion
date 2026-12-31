import type { MilestoneState } from "./ac-milestone-model";
import type { LedgerRow } from "./ac-personal-progress";

export type SavedCard = Pick<MilestoneState["recent"][number], "provider" | "at" | "game" | "title" | "rate" | "completed" | "appId" | "targetId">;

export function recapCards(cards: readonly SavedCard[], consume: (row: LedgerRow) => void) {
  const identity = (e: SavedCard | LedgerRow) => JSON.stringify([e.provider, e.game, e.title, e.at]);
  const game = (e: SavedCard | LedgerRow) => JSON.stringify([e.provider, e.game]);
  const shortcut = (e: SavedCard | LedgerRow) => e.provider + ":" + e.appId;
  const pending = new Map<string, SavedCard>();
  const releases = new Map<string, Set<string>>();
  const shortcutReleases = new Map<string, Set<string>>();
  const legacy: LedgerRow[] = [];

  function remember(map: Map<string, Set<string>>, key: string, release: string) {
    const matches = map.get(key);
    if (matches) matches.add(release);
    else map.set(key, new Set([release]));
  }
  function only(matches?: Set<string>) {
    return matches?.size === 1 ? matches.values().next().value : undefined;
  }
  function emit(row: LedgerRow) {
    const key = identity(row), card = pending.get(key);
    pending.delete(key);
    consume(card ? {
      ...row,
      ...(row.rate === undefined && card.rate !== undefined && { rate: card.rate }),
      completed: Boolean(row.completed || card.completed),
    } : row);
  }

  for (const card of cards) {
    if (!card.game || !card.title || !card.provider || !Number.isSafeInteger(card.at) || card.at <= 0) continue;
    const key = identity(card), previous = pending.get(key);
    pending.set(key, { ...card, completed: Boolean(previous?.completed || card.completed), rate: previous?.rate ?? card.rate });
  }

  return {
    add(row: LedgerRow) {
      if (!row.gameKey) {
        legacy.push(row);
        return;
      }
      if (row.appId !== undefined) remember(shortcutReleases, shortcut(row), row.gameKey);
      remember(releases, game(row), row.gameKey);
      emit(row);
    },
    finish() {
      // Early ledger rows identified a game by its shortcut. Resolve them after
      // reading the newer provider IDs so the order of the records is immaterial.
      for (const row of legacy) {
        const gameKey = only(shortcutReleases.get(shortcut(row))) ?? shortcut(row);
        remember(releases, game(row), gameKey);
        emit({ ...row, gameKey });
      }
      legacy.length = 0;
      for (const [id, card] of pending) {
        const gameKey = card.appId
          ? only(shortcutReleases.get(shortcut(card))) ?? shortcut(card)
          : only(releases.get(game(card))) ?? game(card);
        consume({ provider: card.provider, title: card.title, game: card.game, at: card.at, id,
          ...(card.appId !== undefined && {appId: card.appId}), gameKey, historicalCard: true,
          ...(card.rate !== undefined && {rate: card.rate}), completed: card.completed === true });
      }
      pending.clear();
    },
  };
}
