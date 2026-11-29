import assert from "node:assert/strict";
import test from "node:test";
import {
  formatNativeSteamDate, formatNativeSteamNumber, nativeSteamPlayerCount,
  nativeSteamPlural, nativeSteamText, readNativeSteamLocale,
} from "../src/platform/decky/native-localization";
import { english } from "../src/platform/decky/native-localization/en";
import { german } from "../src/platform/decky/native-localization/de";
import { spanish } from "../src/platform/decky/native-localization/es";
import { polish } from "../src/platform/decky/native-localization/pl";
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
  assert.equal(readNativeSteamLocale(host("fr-FR")), "en");
  assert.equal(readNativeSteamLocale({ get navigator(): never { throw Error("host unavailable"); } } as Window), "en");
  assert.equal(nativeSteamText("guides", undefined, "en"), "Guides");
});

test("translated catalogs cover all English messages and interpolation fields", () => {
  const fields = (message: string) => [...message.matchAll(/\{[a-zA-Z]+\}/gu)].map(([field]) => field).sort();
  const keys = Object.keys(english).sort() as Array<keyof typeof english>;
  for (const [locale, catalog] of Object.entries({ de: german, es: spanish, pl: polish })) {
    assert.deepEqual(Object.keys(catalog).sort(), keys, locale);
    for (const key of keys) {
      assert.ok(catalog[key].trim(), `${locale}:${key}`);
      assert.deepEqual(fields(catalog[key]), fields(english[key]), `${locale}:${key}`);
    }
  }
  assert.equal(nativeSteamText("gameGuides", { title: "Test {count} & Co." }, "pl"), "Poradniki do gry „Test {count} & Co.”");
  assert.equal(nativeSteamText("gameGuides", { title: "Test {count} & Co." }, "de"), "Guides zu „Test {count} & Co.“");
  assert.equal(nativeSteamText("gameGuides", { title: "Test {count} & Co." }, "es"), "Guías de «Test {count} & Co.»");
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
  assert.equal(nativeSteamPlural(1, "de"), "one");
  assert.equal(nativeSteamPlural(2, "de"), "other");
  assert.equal(nativeSteamPlayerCount(2, "de"), "2 Spieler");
});

test("Spanish uses Spanish numbers, dates, and singular and plural forms", () => {
  assert.equal(formatNativeSteamNumber(1234.5, "es"), "1234,5");
  assert.equal(formatNativeSteamDate(new Date("2026-11-28T00:00:00Z"), { month: "long", timeZone: "UTC" }, "es"), "noviembre");
  assert.deepEqual([0, 1, 2].map(count => nativeSteamPlayerCount(count, "es")), ["0 jugadores", "1 jugador", "2 jugadores"]);
});

for (const [language, status, accessibleStatus] of [
  ["pl-PL", "MISTRZOSTWO", "zdobyto mistrzostwo"],
  ["de-DE", "GEMEISTERT", "gemeistert"],
  ["es-419", "DOMINADO", "dominado"],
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
