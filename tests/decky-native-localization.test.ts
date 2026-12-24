import assert from "node:assert/strict";
import test from "node:test";
import {
  ACHIEVEMENT_COMPANION_SETTINGS_STORAGE_KEY,
  parseAchievementCompanionSettings,
} from "../src/core/settings";
import { createDeckySettingsStore, readDeckySettings, saveDeckySettings } from "../src/platform/decky/decky-settings";
import {
  formatNativeSteamDate, formatNativeSteamNumber, formatQamDuration, formatQamRecentActivityInterval, nativeSteamPlayerCount,
  nativeSteamPlural, nativeSteamText, readNativeSteamLocale,
} from "../src/platform/decky/native-localization";
import { english } from "../src/platform/decky/native-localization/en";
import { german } from "../src/platform/decky/native-localization/de";
import { spanish } from "../src/platform/decky/native-localization/es";
import { polish } from "../src/platform/decky/native-localization/pl";
import { russian } from "../src/platform/decky/native-localization/ru";
import { resolveDeckyGamePageAchievementBadgePresentation } from "../src/platform/decky/decky-game-page-achievement-badge-presentation";

function host(language: string, documentLanguage = "") {
  return { navigator: { language }, document: { documentElement: { lang: documentLanguage } } } as Window;
}

test("native Steam recognizes supported languages and falls back safely", () => {
  for (const language of ["pl", "pl-PL", "pl_PL", " POLISH "]) {
    assert.equal(readNativeSteamLocale(host(language)), "pl");
  }
  assert.equal(readNativeSteamLocale(host("", "pl")), "pl");
  assert.equal(readNativeSteamLocale(host("en-US", "pl")), "en");
  for (const language of ["de", "de-DE", "de_AT", "de-CH", " GERMAN "]) {
    assert.equal(readNativeSteamLocale(host(language)), "de");
  }
  assert.equal(readNativeSteamLocale(host("", "de-DE")), "de");
  for (const language of ["es", "es-ES", "es-419", "es_MX", " Spanish ", " LATAM "]) {
    assert.equal(readNativeSteamLocale(host(language)), "es");
  }
  assert.equal(readNativeSteamLocale(host("", "es-419")), "es");
  for (const language of ["ru", "ru-RU", "ru_RU", " RUSSIAN "]) {
    assert.equal(readNativeSteamLocale(host(language)), "ru");
  }
  assert.equal(readNativeSteamLocale(host("", "ru-RU")), "ru");
  assert.equal(readNativeSteamLocale(host("en-US", "ru-RU")), "en");
  assert.equal(readNativeSteamLocale(host("fr-FR")), "en");
  assert.equal(readNativeSteamLocale({ get navigator(): never { throw Error("host unavailable"); } } as Window), "en");
  assert.equal(nativeSteamText("guides", undefined, "en"), "Guides");
});

test("translated catalogs cover all English messages and interpolation fields", () => {
  const fields = (message: string) => [...message.matchAll(/\{[a-zA-Z]+\}/gu)].map(([field]) => field).sort();
  const keys = Object.keys(english).sort() as Array<keyof typeof english>;
  for (const [locale, catalog] of Object.entries({ de: german, es: spanish, pl: polish, ru: russian })) {
    assert.deepEqual(Object.keys(catalog).sort(), keys, locale);
    for (const key of keys) {
      assert.ok(catalog[key].trim(), `${locale}:${key}`);
      assert.deepEqual(fields(catalog[key]), fields(english[key]), `${locale}:${key}`);
    }
  }
  assert.equal(nativeSteamText("gameGuides", { title: "Test {count} & Co." }, "pl"), "Poradniki do gry „Test {count} & Co.”");
  assert.equal(nativeSteamText("gameGuides", { title: "Test {count} & Co." }, "de"), "Guides zu „Test {count} & Co.“");
  assert.equal(nativeSteamText("gameGuides", { title: "Test {count} & Co." }, "es"), "Guías de «Test {count} & Co.»");
  assert.equal(nativeSteamText("gameGuides", { title: "Test {count} & Co." }, "ru"), "Руководства для «Test {count} & Co.»");
});

test("the PlayStation Play bar, PS5 style, and account dialog use the active native locale", () => {
  for (const locale of ["de", "es", "pl", "ru"] as const) {
    for (const key of ["psnOnlineId", "psnTrophies", "psnGameTitle", "psnFindSets", "psnRefresh", "psnRefreshHelp",
      "psnSignIn", "psnSessionExpired", "psnConnectFailed", "psnUnlink", "psnNoProgress", "ps5Style"] as const) {
      assert.notEqual(nativeSteamText(key, undefined, locale), english[key], `${locale}:${key}`);
    }
    const linked = nativeSteamText("psnLinkedTitle", { title: "Grand Theft Auto VI" }, locale);
    assert.match(linked, /Grand Theft Auto VI/u);
    assert.doesNotMatch(linked, /\{title\}/u);
  }
});

test("Polish numbers, dates, and plural rules handle typical Steam game counts", () => {
  assert.deepEqual(
    [1, 2, 5, 12, 22].map(count => nativeSteamPlayerCount(count, "pl")),
    ["1 osoba", "2 osoby", "5 osób", "12 osób", "22 osoby"],
  );
  assert.equal(formatNativeSteamNumber(3.5, "pl"), "3,5");
  assert.match(formatNativeSteamDate(new Date("2026-11-28T00:00:00Z"), { month: "long", timeZone: "UTC" }, "pl"), /listopad/u);
});

test("German formatting uses German numbers, dates, and singular and plural forms", () => {
  assert.equal(formatNativeSteamNumber(1234.5, "de"), "1.234,5");
  assert.equal(formatNativeSteamDate(new Date("2026-11-28T00:00:00Z"), { month: "long", timeZone: "UTC" }, "de"), "November");
  assert.deepEqual([0, 1, 2].map(count => nativeSteamPlayerCount(count, "en")), ["0 players", "1 player", "2 players"]);
  assert.equal(nativeSteamPlural(1, "de"), "one");
  assert.equal(nativeSteamPlural(2, "de"), "other");
  assert.equal(nativeSteamPlayerCount(2, "de"), "2 Spieler");
});

test("Spanish uses Spanish numbers, dates, and singular and plural forms", () => {
  assert.equal(formatNativeSteamNumber(1234.5, "es"), "1234,5");
  assert.equal(formatNativeSteamDate(new Date("2026-11-28T00:00:00Z"), { month: "long", timeZone: "UTC" }, "es"), "noviembre");
  assert.deepEqual([0, 1, 2].map(count => nativeSteamPlayerCount(count, "es")), ["0 jugadores", "1 jugador", "2 jugadores"]);
});

test("Russian formatting handles Steam player counts, activity counts, numbers, and dates", () => {
  assert.deepEqual(
    [0, 1, 2, 5, 11, 12, 14, 21, 22, 25, 111].map(count => nativeSteamPlayerCount(count, "ru")),
    ["0 игроков", "1 игрок", "2 игрока", "5 игроков", "11 игроков", "12 игроков", "14 игроков", "21 игрок", "22 игрока", "25 игроков", "111 игроков"],
  );
  assert.deepEqual([21, 22, 25, 1.5].map(count => nativeSteamPlural(count, "ru")), ["one", "few", "many", "other"]);
  assert.equal(formatNativeSteamNumber(1234.5, "ru"), "1\u00a0234,5");
  assert.equal(formatNativeSteamDate(new Date("2026-11-28T00:00:00Z"), { month: "long", timeZone: "UTC" }, "ru"), "ноябрь");

  assert.equal(nativeSteamText("activityMoreOne", { count: 21 }, "ru"), "Ещё 21 достижение");
  assert.equal(nativeSteamText("activityMoreFew", { count: 22 }, "ru"), "Ещё 22 достижения");
  assert.equal(nativeSteamText("activityMoreMany", { count: 25 }, "ru"), "Ещё 25 достижений");
});

for (const [language, status, accessibleStatus] of [
  ["pl-PL", "MISTRZOSTWO", "zdobyto mistrzostwo"],
  ["de-DE", "GEMEISTERT", "gemeistert"],
  ["es-419", "DOMINADO", "dominado"],
  ["ru-RU", "МАСТЕРСТВО", "достигнуто мастерство"],
] as const) test(`badge uses ${language} while retaining progress and variant`, t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: host(language) });
  t.after(() => {
    if (previous === undefined) Reflect.deleteProperty(globalThis, "window");
    else Object.defineProperty(globalThis, "window", previous);
  });
  const badge = resolveDeckyGamePageAchievementBadgePresentation({
    status: "ready", appId: "77", provider: "retroachievements", completionStatus: "mastered", earned: 27, total: 27,
  });
  assert.equal(badge?.statusLabel, status);
  assert.equal(badge?.variant, "mastered");
  assert.equal(badge?.countLabel, "27 / 27");
  assert.equal(badge?.progress, 1);
  assert.ok(badge?.ariaLabel.includes(`77`) && badge.ariaLabel.includes(accessibleStatus));
  assert.match(badge?.ariaLabel ?? "", /27 \/ 27/u);
});

test("native Steam language preference persists and overrides the host on an existing badge", async t => {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const storage = new Map([[ACHIEVEMENT_COMPANION_SETTINGS_STORAGE_KEY, JSON.stringify({
    theme: "ac-ember",
    gamePageAchievementBadgeStyle: "minimal",
  })]]);
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    },
  });
  Object.defineProperty(globalThis, "window", { configurable: true, value: host("en-US") });
  t.after(async () => {
    await createDeckySettingsStore().delete(ACHIEVEMENT_COMPANION_SETTINGS_STORAGE_KEY);
    if (previousStorage === undefined) Reflect.deleteProperty(globalThis, "localStorage");
    else Object.defineProperty(globalThis, "localStorage", previousStorage);
    if (previousWindow === undefined) Reflect.deleteProperty(globalThis, "window");
    else Object.defineProperty(globalThis, "window", previousWindow);
  });

  const summary = { status: "ready", provider: "steam", appId: "7", earned: 2, total: 8 } as const;
  assert.equal(readDeckySettings().nativeSteamLanguage, "auto");
  assert.equal(resolveDeckyGamePageAchievementBadgePresentation(summary)?.statusLabel, "IN PROGRESS");
  assert.equal(await saveDeckySettings({ ...readDeckySettings(), nativeSteamLanguage: "de" }), true);
  const saved = parseAchievementCompanionSettings(storage.get(ACHIEVEMENT_COMPANION_SETTINGS_STORAGE_KEY));
  assert.equal(saved.nativeSteamLanguage, "de");
  assert.equal(saved.theme, "ac-ember");
  assert.equal(saved.gamePageAchievementBadgeStyle, "minimal");

  assert.equal(readNativeSteamLocale(), "de");
  assert.equal(window.navigator.language, "en-US");
  assert.equal(resolveDeckyGamePageAchievementBadgePresentation(summary)?.statusLabel, german.badgeProgress);
  assert.equal(resolveDeckyGamePageAchievementBadgePresentation(summary)?.countLabel, "2 / 8");
  assert.equal(nativeSteamText("guides"), german.guides);
  assert.equal(formatNativeSteamNumber(1234.5), "1.234,5");
  assert.equal(nativeSteamText("qamProviderSettings"), "Anbieter-Einstellungen");
  assert.equal(formatQamRecentActivityInterval("7d"), "7 Tage");

  assert.equal(await saveDeckySettings({ ...readDeckySettings(), nativeSteamLanguage: "pl" }), true);
  assert.equal(nativeSteamText("qamBadgeSize"), "Rozmiar odznaki");
  assert.equal(nativeSteamText("qamCheckUpdates"), "Sprawdź aktualizacje");
  assert.equal(formatQamDuration(4, "week"), "4 tygodnie");
  assert.equal(formatQamDuration(12, "week"), "12 tygodni");

  assert.equal(await saveDeckySettings({ ...readDeckySettings(), nativeSteamLanguage: "en" }), true);
  assert.equal(readNativeSteamLocale(host("pl-PL")), "en");
  assert.equal(await saveDeckySettings({ ...readDeckySettings(), nativeSteamLanguage: "auto" }), true);
  assert.equal(readNativeSteamLocale(host("pl-PL")), "pl");
  assert.equal(readNativeSteamLocale(), "en");
  assert.equal(nativeSteamText("qamCheckUpdates"), "Check for Updates");
  assert.equal(parseAchievementCompanionSettings('{"nativeSteamLanguage":"invalid"}').nativeSteamLanguage, "auto");
});
