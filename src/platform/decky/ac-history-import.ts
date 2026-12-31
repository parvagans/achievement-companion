import { historyIdentity, historyKinds, type HistoryKind } from "@core/ac-history-model";
import { milestoneKinds } from "@core/ac-milestone-model";

function check(valid: unknown): asserts valid {
  if (!valid) throw Error("Invalid history record");
}
const object = (value: unknown) => !!value && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === "string" && value.length <= 8192;
const id = (value: unknown): value is string => text(value) && !!value.trim() && value.length <= 512;
const number = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
const count = (value: unknown): value is number => number(value) && Number.isSafeInteger(value);
const positive = (value: unknown): value is number => count(value) && value > 0;
const timestamp = (value: unknown) => positive(value) && value <= Date.now() + 1500;
const app = (value: unknown) => positive(value) && value <= 0xffffffff;
const rate = (value: unknown) => number(value) && value > 0 && value <= 100;
const boolean = (value: unknown) => typeof value === "boolean";
const optional = (valid: (value: unknown) => boolean) => (value: unknown) => value === undefined || valid(value);
const oneOf = (...values: string[]) => (value: unknown) => typeof value === "string" && values.includes(value);

type Shape = Record<string, (value: unknown) => boolean>;
function matches(value: unknown, shape: Shape) {
  if (!object(value)) return false;
  const fields = value as Record<string, unknown>;
  return Object.keys(fields).every(key => Object.hasOwn(shape, key)) &&
    Object.keys(shape).every(key => shape[key]!(fields[key]));
}

const snapshot = { rate, source: text, observed: timestamp, mode: text };
const summary = {
  viewer: id, provider: id, appId: app, id, at: timestamp, gameKey: optional(text), game: optional(text),
  title: optional(text), completed: optional(boolean), rate: optional(rate), rateObserved: optional(timestamp),
  origin: optional(oneOf("live", "refresh", "imported")),
};
const score = { points: optional(count), score: optional(count), grade: optional(text) };
const progress = { eventId: id, at: timestamp, revision: text, total: optional(positive), earned: optional(count) };
const shapes: Record<HistoryKind, Shape> = {
  players: { uuid: id, firstVersion: id, lastVersion: id, timezone: id, start: timestamp },
  schema_migrations: { version: positive, at: timestamp, legacy: id },
  milestone_recaps: { cards: value => Array.isArray(value) && value.length <= 20 && value.every(card =>
    matches(card, { provider: id, game: text, title: text, at: timestamp, rate: optional(rate),
      completed: optional(boolean), appId: optional(app), targetId: optional(id) })) },
  provider_accounts: { provider: id, account: optional(text) },
  games: { game: optional(text), provider: id },
  game_releases: { game: optional(text), provider: id, externalId: optional(text), platform: optional(text),
    appId: app, developer: optional(text), publisher: optional(text), genre: optional(text) },
  achievement_sets: { set: text, release: text, total: optional(positive), externalId: optional(text) },
  achievements: { set: text, id, title: optional(text), hidden: optional(boolean), description: optional(text),
    requirement: optional(number), ...score },
  unlock_events: {
    eventId: id, type: oneOf("earned", "reset", "revoked", "corrected"), provider: id, account: text,
    release: text, set: text, revision: text, achievement: text, mode: id, appId: app, at: timestamp,
    observed: timestamp, timezone: id, sessionId: optional(id), source: text, accuracy: oneOf("estimated", "provider"),
    rate: optional(value => matches(value, snapshot)), ...score, total: optional(positive), position: optional(count),
    version: id, previous: optional(id), identity: optional(text), origin: optional(oneOf("live", "refresh", "imported")),
    verification: optional(oneOf("local", "observed", "provider_verified", "flagged")), verifiedBy: optional(text),
    flags: optional(value => Array.isArray(value) && value.length <= 32 && value.every(id)),
  },
  unlocks: { eventId: id, at: timestamp, earned: boolean, appId: app, origin: summary.origin, latestRate: optional(rate) },
  game_progress: { ...progress, first: optional(timestamp), completed: boolean },
  completions: { ...progress, progress: text, firstObservedUnlock: timestamp },
  sessions: { viewer: id, key: id, appId: app, start: timestamp, resumed: count, activeMs: count,
    release: optional(text), lastEarned: optional(count), total: optional(count), endReason: id,
    observedUntil: timestamp, confidence: oneOf("observed") },
  rarity_history: { ...snapshot, eventId: id, achievement: text },
  milestone_definitions: { kind: oneOf(...milestoneKinds), version: positive },
  milestones: { eventId: id, definition: id, at: timestamp, value: count },
  challenges: { unlocks: positive, rareBelow: rate, completions: positive, match: oneOf("any") },
  player_challenges: { eventId: id, definition: id, at: timestamp, streak: count },
  verification: { eventId: optional(id), identity: text, at: optional(value => Number.isSafeInteger(value)), observed: timestamp, verifiedBy: optional(id),
    verification: oneOf("local", "observed", "provider_verified", "flagged"), flags: value => Array.isArray(value) && value.every(id) },
};

function tuple(key: string, length: number) {
  const values = JSON.parse(key);
  check(Array.isArray(values) && values.length === length && values.every(id) && JSON.stringify(values) === key);
  return values as string[];
}

function checkRevision(key: string, set: string, total: unknown) {
  const parts = JSON.parse(key);
  check(Array.isArray(parts) && parts.length === 3 && parts[0] === set && parts[1] === (total ?? null)
    && (parts[2] === null || text(parts[2])) && JSON.stringify(parts) === key);
}

type Progress = { progress: string; revision: string; total: number | undefined; earned: number | undefined; completed: boolean };
type Reference = { at?: number; achievement?: string; progress?: Progress };
type Fact = { id: string; revision: string; total: number | undefined; position: number | undefined; identity: string; type: string; appId: number; at: number; previous: string | undefined };
type Summary = { provider: string; appId: number; at: number; gameKey?: string; rateObserved?: number; completed?: boolean | undefined };
type Ownership = { identity: string; eventId: string; earned: boolean; at: number; appId: number };
type Data = Record<string, unknown> & { eventId: string; appId: number; at: number; type: string; previous?: string;
  provider: string; release: string; set: string; account: string; achievement: string; mode: string; revision: string; total?: number;
  earned: number | boolean; position?: number; flags?: string[]; identity: string; verification: string; origin: string; verifiedBy?: string };
export type Row = Summary & { viewer: string; id: string; origin: string; kind: HistoryKind; key: string;
  schema: number; observed: number; data: Data };

// Retain only the join keys needed across pages. Full records remain in the staging store.
export class HistoryBackup {
  private summaries = new Map<string, Summary>();
  private facts = new Map<string, Fact>();
  private ownership: Ownership[] = [];
  private completions = new Set<string>();
  private references = new Map<string, Reference>();
  private legacy = new Set<string>();

  constructor(private viewer: string) {}

  validate(row: Row, importing: boolean) {
    check(object(row) && row.viewer === this.viewer);
    if (row.kind === undefined) {
      check(matches(row, summary) && row.provider.length <= 160);
      if (row.gameKey !== undefined) {
        check(typeof row.completed === "boolean");
        check(!this.summaries.has(row.id));
        this.summaries.set(row.id, { provider: row.provider, appId: row.appId, at: row.at,
          gameKey: row.gameKey, completed: row.completed });
      } else {
        check(row.rateObserved === undefined && row.origin !== "live" && row.origin !== "refresh");
        this.legacy.add(JSON.stringify([row.provider, row.appId, row.id, row.at]));
      }
      if (importing) row.origin = "imported";
      return true;
    }
    const { kind, key, data } = row;
    check(historyKinds.includes(kind) && row.schema === 1 && text(key) && key.trim() && timestamp(row.observed)
      && Object.keys(row).every(field => ["viewer", "kind", "schema", "key", "observed", "data"].includes(field))
      && matches(data, shapes[kind]));
    if (kind === "milestone_recaps") return key === "retained-v1";
    if (kind === "verification") return !importing;
    const { eventId, appId, at, provider, total, earned } = data;
    if (eventId && kind !== "unlock_events") {
      const reference = this.references.get(eventId) ?? {};
      if (at !== undefined) {
        check(reference.at === undefined || at === reference.at);
        reference.at = at;
      }
      if (kind === "rarity_history") {
        check(!reference.achievement || reference.achievement === data.achievement);
        reference.achievement = data.achievement;
      }
      if (kind === "game_progress" || kind === "completions") {
        const progress = kind === "game_progress" ? key : String(data["progress"]);
        const completed = kind === "completions" || data["completed"] === true;
        const prior = reference.progress;
        check(!prior || (prior.progress === progress && prior.revision === data.revision &&
          prior.earned === earned && prior.total === total && prior.completed === completed));
        reference.progress = { progress, revision: data.revision, total, earned: earned as number | undefined, completed };
      }
      this.references.set(eventId, reference);
    }
    switch (kind) {
      case "unlock_events": {
        const [, account] = tuple(data.account, 2);
        const [, release, set, achievement] = tuple(data.achievement, 4);
        const identity = historyIdentity({ provider, appId, at, id: achievement!, title: "", game: "",
          history: { account, release, set, mode: data.mode } });
        check(eventId === key && !this.facts.has(key) && provider.length <= 160 &&
          data.account === identity.account && data.release === identity.release && data.set === identity.set &&
          data.achievement === identity.achievement && (data.identity === undefined || data.identity === identity.key));
        checkRevision(data.revision, identity.set, total);
        check(data.position === undefined || (data.position <= (total ?? Infinity) &&
          (data.position > 0 || data.type === "reset" || data.type === "revoked")));
        this.facts.set(key, { id: key, identity: identity.key, type: data.type, appId, at,
          previous: data.previous, revision: data.revision, total, position: data.position });
        if (importing) {
          data.identity = identity.key;
          data.origin = "imported";
          data.flags ??= [];
          data.verification = data.flags.length || data.verification === "flagged" ? "flagged" : "local";
          delete data.verifiedBy;
        }
        break;
      }
      case "unlocks":
        if (importing) data.origin = "imported";
        this.ownership.push({ identity: key, eventId, appId, at, earned: earned === true });
        break;
      case "completions":
        check(eventId === key && !this.completions.has(key) && (earned === undefined || total === undefined || earned === total));
        this.completions.add(key);
        break;
      case "sessions":
        check(data["viewer"] === this.viewer && key === data["key"] && Number(data["observedUntil"]) >= Number(data["start"]));
        break;
      case "players": check(key === "self"); break;
      case "schema_migrations": check(key === String(data["version"])); break;
      case "provider_accounts": check(key === JSON.stringify([provider, data.account || "local"])); break;
      case "games":
      case "game_releases": check(tuple(key, 2)[0] === provider); break;
      case "achievement_sets": {
        const [owner, release, group] = tuple(data.set, 3);
        check(data.release === JSON.stringify([owner, release]) && group === (data["externalId"] || "base"));
        checkRevision(key, data.set, total);
        break;
      }
      case "achievements": {
        const [owner, release, group, id] = tuple(key, 4);
        check(data["set"] === JSON.stringify([owner, release, group]) && id === data["id"]);
        break;
      }
      case "game_progress": check(earned === undefined || total === undefined || Number(earned) <= total); break;
      case "milestones": check(key === eventId + ":" + data["definition"]); break;
      case "milestone_definitions": check(key === data["kind"] + ":" + data["version"]); break;
      case "player_challenges": check(key === eventId && data["definition"] === "weekly:1"); break;
      case "challenges": check(key === "weekly:1"); break;
    }
    return true;
  }

  finish() {
    for (const [id, { at, progress, achievement }] of this.references) {
      const fact = this.facts.get(id);
      check(fact && (!at || fact.at === at));
      if (achievement || progress) {
        const [provider, owner, mode, release, group, nativeId] = tuple(fact.identity, 6);
        if (achievement) check(achievement === JSON.stringify([provider, release, group, nativeId]));
        if (progress) check(progress.progress === JSON.stringify([provider, owner, mode, release, group]) &&
          progress.revision === fact.revision && progress.total === fact.total && progress.earned === fact.position &&
          progress.completed === this.completions.has(id));
      }
    }
    // Each identity must have exactly one unbranched history. Walking backwards
    // consumes each event once, rejecting cycles, forks and disconnected replays.
    for (const owner of this.ownership) {
      const latest = this.facts.get(owner.eventId);
      check(latest && latest.at === owner.at && latest.appId === owner.appId);
      const parts = tuple(owner.identity, 6);
      let current: Fact | undefined = latest;
      let earned = owner.earned;
      let previousType: string | undefined;
      while (current) {
        check(current.identity === owner.identity && earned === (current.type === "earned" || current.type === "corrected"));
        const previous: Fact | undefined = current.previous ? this.facts.get(current.previous) : undefined;
        check(current.previous ? previous : current.type === "earned");
        if (previous && current.type !== "corrected") check(earned ? current.at > previous.at : current.at >= previous.at);
        if (this.legacy.size) check(!this.legacy.has(JSON.stringify([parts[0], current.appId, parts[5], current.at])));
        const row = this.summaries.get(current.id);
        if (earned) check(!!row === (current === latest || previousType === "reset"));
        if (row) {
          check(earned && row.provider === parts[0] && row.gameKey === JSON.stringify([parts[0], parts[3]]) &&
            row.appId === current.appId && row.at === current.at && row.completed === this.completions.has(current.id));
          this.summaries.delete(current.id);
        }
        check(earned || !this.completions.has(current.id));
        this.facts.delete(current.id);
        earned = current.type !== "earned";
        previousType = current.type;
        current = previous;
      }
    }
    check(!this.facts.size && !this.summaries.size);
  }
}
