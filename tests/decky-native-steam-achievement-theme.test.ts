import assert from "node:assert/strict";
import test from "node:test";
import { createElement, useEffect, type ReactNode } from "react";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getSteamAchievementHeroBackdropSources, getSteamLibraryHeroArtworkUrl } from "../src/platform/decky/decky-steam-game-artwork";
import { getNativeSteamAchievementArtworkSources } from "../src/providers/steam/artwork";
import { loadLocalComponent } from "./helpers/render-decky-component";

const source = "src/platform/decky";
const { exports: dates } = loadLocalComponent(`${source}/decky-native-achievement-dates.tsx`, {
  "./decky-settings": { useDeckySettings: () => ({ nativeSteamLanguage: "de" }) },
  "./decky-native-achievement-actions": {},
});
const { exports: theme } = loadLocalComponent(`${source}/decky-native-steam-achievement-theme.tsx`, {
  "./assets/steam.svg": "steam.svg",
  "./assets/globe.svg": "globe.svg",
  "./assets/unlocked-lock.svg": "unlocked-lock.svg",
  "./decky-native-achievement-dates": dates,
  react: { ...React, useLayoutEffect: useEffect },
});

const appId = 1583230;
const steamCache = `https://steamloopback.host/clientassets/achievements/${appId}/`;
const newest = Date.parse("2026-08-31T12:06:00Z") / 1000;
const hash = "d081048291a422432720ec71721d7e6b58add966";
const row = (internal_key: number, name: string) => ({ internal_key, name, icon_achieved: hash });
const schema = { groups: [
  { id: 0, achievements: [row(100, "Base game unlock"), row(101, "Locked secret")] },
  { id: 23, achievements: [row(200, "Newest earned DLC achievement"), row(200, "Duplicate"), row(201, "Older unlock without a date")] },
  { id: 24, archived: true, achievements: [row(300, "Archived")] },
  { id: 25, developeronly: true, achievements: [row(301, "Developer only")] },
] };
const progress = { achievements: {
  100: { unlocked: true, unlock_time: newest - 86_400 },
  101: { unlocked: false, unlock_time: newest + 1 },
  200: { unlocked: true, unlock_time: newest },
  201: { unlocked: true, unlock_time: 0 },
  300: { unlocked: true, unlock_time: newest + 1 },
  301: { unlocked: true, unlock_time: newest + 2 },
} };

test("Steam latest includes earned DLC, ignores unavailable rows and leaves counts and native groups intact", () => {
  const snapshot = JSON.stringify(schema);
  const state = theme.readNativeSteamHeroProgress(appId, schema, progress);
  assert.deepEqual(state, {
    earned: 3, total: 4, latest: { strName: "Newest earned DLC achievement",
      strImage: `${steamCache}${hash}.jpg`, artworkSources: [`${steamCache}${hash}.jpg`,
        `https://media.steampowered.com/steamcommunity/public/images/apps/${appId}/${hash}.jpg`], rtUnlocked: newest },
  });
  assert.equal(JSON.stringify(schema), snapshot);
  assert.deepEqual(theme.readNativeSteamHeroProgress(appId, schema, { achievements: {} }), { earned: 0, total: 4, latest: undefined });
  assert.equal(theme.readNativeSteamHeroProgress(appId, undefined, progress), undefined);
});

test("rare count requires an earned row with a valid rate below 10%, independent of unlock time", () => {
  const rates = { 100: 9.99, 101: 2, 200: 10, 201: 0, 300: 1, 301: 1 };
  assert.deepEqual(theme.readNativeSteamHeroProgress(appId, schema, progress, rates).rare, { count: 2, partial: false });
  assert.deepEqual(theme.readNativeSteamHeroProgress(appId, schema, progress, { 200: 1 }).rare, { count: 1, partial: true });
  assert.equal(theme.readNativeSteamHeroProgress(appId, schema, progress, { 100: -1, 200: 10, 201: NaN }).rare, undefined);
});

test("Steam uses the same latest unlock and regional date in the compact and expanded hero", () => {
  const fileName = "aac6bc76a37fa5158162a349af43cf575606e02f.jpg";
  const artwork = `https://media.steampowered.com/steamcommunity/public/images/apps/${appId}/${fileName}`;
  const versionedSchema = { groups: schema.groups.map(group => ({ ...group,
    achievements: group.achievements.map(row => ({ ...row, icon_achieved: fileName })),
  })) };
  const state = theme.readNativeSteamHeroProgress(appId, versionedSchema, progress, { 100: 1, 200: 2, 201: 3 });
  assert.deepEqual(state.latest.artworkSources, [`${steamCache}${fileName}`, artwork]);
  for (const layout of ["compact", "expanded"]) {
    const markup = renderToStaticMarkup(createElement(theme.SteamAchievementHeroContent, {
      appId, progress: state, layout,
      host: { title: "High on Life", artwork: "native.png", portrait: false, pane: { ownerDocument: {} } },
      steamDetails: { portraitArtwork: "portrait.png" },
      subscribeArtwork: () => () => {},
    }) as ReactNode);
    assert.match(markup, /data-ac-native-achievement-hero="steam"/u);
    assert.match(markup, /value="3" max="4"/u);
    assert.match(markup, /ac-native-hero-rare.*3 rare/u);
    assert.match(markup, /Newest earned DLC achievement/u);
    assert.ok(markup.includes(`<img src="${steamCache}${fileName}" alt=""`));
    assert.match(markup, /<time[^>]*dateTime="2026-08-31T12:06:00\.000Z"[^>]*>.*31\.08\.26,/u);
    assert.match(markup, new RegExp(`ac-steam-achievement-title-art.*?/apps/${appId}/library_hero[.]jpg`, "su"));
    assert.doesNotMatch(markup, /header[.]jpg|Locked secret|Developer only/u);
  }
});

test("the Steam hero preserves complete legacy artwork URLs and handles missing artwork", () => {
  const url = "https://cdn.steamstatic.com/other/legacy.jpg";
  for (const [source, expected] of [[url, url], [undefined, ""]] as const) {
    const schema = { groups: [{ achievements: [{ internal_key: 200, name: "Latest unlock", icon_achieved: source }] }] };
    const state = theme.readNativeSteamHeroProgress(appId, schema, progress);
    assert.equal(state.latest.strImage, expected);
  }
});


test("Steam uses the active game's icon cache before its CDN and rejects other games' cached icons", () => {
  const file = `${hash}.jpg`;
  const mediaCdn = `https://media.steampowered.com/steamcommunity/public/images/apps/${appId}/${file}`;
  const steamCdn = `https://cdn.akamai.steamstatic.com/steamcommunity/public/images/apps/${appId}/${file}`;
  for (const source of [file, hash, `/clientassets/achievements/${appId}/${file}`, steamCache + file]) {
    assert.deepEqual(getNativeSteamAchievementArtworkSources(appId, source), [steamCache + file, mediaCdn]);
  }
  assert.deepEqual(getNativeSteamAchievementArtworkSources(appId, steamCdn), [steamCache + file, steamCdn]);
  assert.deepEqual(getNativeSteamAchievementArtworkSources(appId, `/clientassets/achievements/123/${file}`), []);
  assert.deepEqual(getNativeSteamAchievementArtworkSources(appId, `/clientassets/achievements/${appId}/nested/${file}`), []);
});

test("custom Steam library heroes take precedence over Steam artwork and stable CDN fallback", () => {
  const localHero = "https://steamloopback.host/custom-image.jpg";
  const secondLocalHero = "https://steamloopback.host/custom-image.png";
  const currentHero = "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1583230/art/library_hero.jpg";
  const cdn = getSteamLibraryHeroArtworkUrl(appId);
  assert.deepEqual(getSteamAchievementHeroBackdropSources(appId, [localHero, secondLocalHero], [localHero, currentHero, cdn]), [
    { url: localHero, custom: true },
    { url: secondLocalHero, custom: true },
    { url: currentHero, custom: false },
    { url: cdn, custom: false },
  ]);
  assert.deepEqual(getSteamAchievementHeroBackdropSources(appId, [], [undefined, "", currentHero]), [
    { url: currentHero, custom: false },
    { url: cdn, custom: false },
  ]);
  assert.deepEqual(getSteamAchievementHeroBackdropSources(appId), [{ url: cdn, custom: false }]);
});
