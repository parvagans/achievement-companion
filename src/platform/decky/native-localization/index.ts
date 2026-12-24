import type { NativeSteamLanguage, RecentActivityInterval } from "@core/settings";
import { readDeckySettings } from "../decky-settings";
import { german } from "./de";
import { english } from "./en";
import { spanish } from "./es";
import { polish } from "./pl";
import { russian } from "./ru";

const catalogs = { en: english, de: german, es: spanish, pl: polish, ru: russian } satisfies Record<Exclude<NativeSteamLanguage, "auto">, Record<keyof typeof english, string>>;

export type NativeSteamLocale = keyof typeof catalogs;
export type NativeSteamMessage = keyof typeof english;

type MessageValues = Readonly<Record<string, string | number>>;
type NativeWindow = Pick<Window, "navigator" | "document">;

function normalizeLanguage(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase().split(/[-_]/u)[0] ?? "" : "";
}

/** Use the plugin preference, or the language signal Decky Loader reads in Steam. */
export function readNativeSteamLocale(
  source: NativeWindow | undefined = typeof window === "undefined" ? undefined : window,
): NativeSteamLocale {
  const preference = readDeckySettings().nativeSteamLanguage;
  if (preference !== "auto") return preference;
  try {
    const language = normalizeLanguage(source?.navigator?.language)
      || normalizeLanguage(source?.document?.documentElement?.lang);
    if (language === "de" || language === "german") return "de";
    if (language === "es" || language === "spanish" || language === "latam") return "es";
    if (language === "pl" || language === "polish") return "pl";
    return language === "ru" || language === "russian" ? "ru" : "en";
  } catch {
    return "en";
  }
}

const numbers = {
  en: new Intl.NumberFormat("en"),
  de: new Intl.NumberFormat("de"),
  es: new Intl.NumberFormat("es"),
  pl: new Intl.NumberFormat("pl"),
  ru: new Intl.NumberFormat("ru"),
};
const percentages = new Map<NativeSteamLocale, Intl.NumberFormat>();
const plurals = {
  en: new Intl.PluralRules("en"),
  de: new Intl.PluralRules("de"),
  es: new Intl.PluralRules("es"),
  pl: new Intl.PluralRules("pl"),
  ru: new Intl.PluralRules("ru"),
};

export function formatNativeSteamNumber(value: number, locale = readNativeSteamLocale()): string {
  return numbers[locale].format(value);
}

const recentActivityPeriods = {
  "7d": [7, "day"],
  "14d": [14, "day"],
  "30d": [30, "day"],
  "12w": [12, "week"],
  "12m": [12, "month"],
} as const satisfies Record<RecentActivityInterval, readonly [number, string]>;

export function formatQamDuration(value: number, unit: "day" | "week" | "month"): string {
  return new Intl.NumberFormat(readNativeSteamLocale(), { style: "unit", unit, unitDisplay: "long" }).format(value);
}

export function formatQamRecentActivityInterval(interval: RecentActivityInterval): string {
  const [value, unit] = recentActivityPeriods[interval];
  return formatQamDuration(value, unit);
}

export function formatNativeSteamPercent(fraction: number, locale = readNativeSteamLocale()): string {
  let formatter = percentages.get(locale);
  if (formatter === undefined) {
    formatter = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
    percentages.set(locale, formatter);
  }
  return formatter.format(fraction);
}

export function formatNativeSteamDate(
  date: Date,
  options: Intl.DateTimeFormatOptions,
  locale = readNativeSteamLocale(),
): string {
  return date.toLocaleDateString(locale === "en" && readDeckySettings().nativeSteamLanguage === "auto" ? undefined : locale, options);
}

export function nativeSteamText(key: NativeSteamMessage, values?: MessageValues, locale = readNativeSteamLocale()): string {
  return (catalogs[locale][key] ?? english[key]).replace(/\{([a-zA-Z]+)\}/gu, (placeholder, name: string) => {
    const value = values?.[name];
    return typeof value === "number" ? formatNativeSteamNumber(value, locale) : value ?? placeholder;
  });
}

export function nativeSteamPlayerCount(count: number, locale = readNativeSteamLocale()): string {
  const plural = nativeSteamPlural(count, locale);
  const key = plural === "one" ? "playerCountOne" : plural === "few" ? "playerCountFew" : "playerCountMany";
  return nativeSteamText(key, { count }, locale);
}

export function nativeSteamPlural(count: number, locale = readNativeSteamLocale()): Intl.LDMLPluralRule {
  return plurals[locale].select(count);
}

const trophyGrades = new Map<string, NativeSteamMessage>([
  ["bronze", "gradeBronze"], ["silver", "gradeSilver"], ["gold", "gradeGold"], ["platinum", "gradePlatinum"],
]);

export function nativeSteamTrophyGrade(grade: unknown): string {
  const key = typeof grade === "string" ? trophyGrades.get(grade) : undefined;
  return key === undefined ? "" : nativeSteamText(key);
}
