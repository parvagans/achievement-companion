import { german } from "./de";
import { english } from "./en";
import { spanish } from "./es";
import { polish } from "./pl";

const catalogs = { en: english, de: german, es: spanish, pl: polish };

export type NativeSteamLocale = keyof typeof catalogs;
export type NativeSteamMessage = keyof typeof english;

type MessageValues = Readonly<Record<string, string | number>>;
type NativeWindow = Pick<Window, "navigator" | "document">;

function normalizeLanguage(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase().split(/[-_]/u)[0] ?? "" : "";
}

/** Use the Chromium language signal Decky Loader reads in Steam's frontend. */
export function readNativeSteamLocale(
  source: NativeWindow | undefined = typeof window === "undefined" ? undefined : window,
): NativeSteamLocale {
  try {
    const language = normalizeLanguage(source?.navigator?.language)
      || normalizeLanguage(source?.document?.documentElement?.lang);
    if (language === "de" || language === "german") return "de";
    if (language === "es" || language === "spanish" || language === "latam") return "es";
    return language === "pl" || language === "polish" ? "pl" : "en";
  } catch {
    return "en";
  }
}

const numbers = {
  en: new Intl.NumberFormat("en"),
  de: new Intl.NumberFormat("de"),
  es: new Intl.NumberFormat("es"),
  pl: new Intl.NumberFormat("pl"),
};
const plurals = { de: new Intl.PluralRules("de"), es: new Intl.PluralRules("es"), pl: new Intl.PluralRules("pl") };

export function formatNativeSteamNumber(value: number, locale = readNativeSteamLocale()): string {
  return numbers[locale].format(value);
}

export function formatNativeSteamDate(
  date: Date,
  options: Intl.DateTimeFormatOptions,
  locale = readNativeSteamLocale(),
): string {
  return date.toLocaleDateString(locale === "en" ? undefined : locale, options);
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
  return locale === "en" ? "other" : plurals[locale].select(count);
}

const trophyGrades = new Map<string, NativeSteamMessage>([
  ["bronze", "gradeBronze"], ["silver", "gradeSilver"], ["gold", "gradeGold"], ["platinum", "gradePlatinum"],
]);

export function nativeSteamTrophyGrade(grade: unknown): string {
  const key = typeof grade === "string" ? trophyGrades.get(grade) : undefined;
  return key === undefined ? "" : nativeSteamText(key);
}
