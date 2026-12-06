import { callDeckyBackendMethod } from "./decky-backend-bridge";

const formFactors = {
  "steam-deck-lcd": "handheld",
  "steam-deck-oled": "handheld",
  "steam-machine": "computer",
  "steamos-handheld": "handheld",
  "steamos-computer": "computer",
  unknown: "unknown",
} as const;

export interface DeckySteamHardware {
  readonly kind: keyof typeof formFactors;
  readonly formFactor: (typeof formFactors)[keyof typeof formFactors];
  readonly isSteamOS: boolean;
}

const unknown: DeckySteamHardware = Object.freeze({ kind: "unknown", formFactor: "unknown", isSteamOS: false });
let hardware: Promise<DeckySteamHardware> | undefined;

export function normalizeDeckySteamHardware(value: unknown): DeckySteamHardware {
  if (typeof value !== "object" || value === null) return unknown;
  const { kind, isSteamOS } = value as { kind?: unknown; isSteamOS?: unknown };
  if (typeof kind !== "string" || !Object.hasOwn(formFactors, kind) || typeof isSteamOS !== "boolean") return unknown;
  const knownKind = kind as DeckySteamHardware["kind"];
  return { kind: knownKind, formFactor: formFactors[knownKind], isSteamOS };
}

/** One local Decky request per frontend session. Its result is independent of page layout. */
export function loadDeckySteamHardware(): Promise<DeckySteamHardware> {
  return hardware ??= callDeckyBackendMethod<unknown>("get_native_steam_hardware")
    .then(normalizeDeckySteamHardware, () => unknown);
}
