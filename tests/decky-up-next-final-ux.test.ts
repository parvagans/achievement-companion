import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createElement, Fragment, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { components } from "./helpers/decky-component-declarations";
import { DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS, loadAchievementCompanionSettings, normalizeAchievementCompanionSettings, saveAchievementCompanionSettings } from "../src/core/settings";
import { DeckyNativeUpNextPreviewCard } from "../src/platform/decky/decky-native-up-next-preview-card";
import { createNativeUpNextPreviewSession, measureNativeUpNextPreviewPlacement, nativeUpNextPresentation, placeNativeUpNextPreview, shouldShowNativeUpNextPreview, toNativeUpNextBadgeOffset } from "../src/platform/decky/decky-native-up-next-preview-model";
import { DeckyAchievementArtwork } from "../src/platform/decky/decky-achievement-artwork";
import { DeckyAchievementTypeBadge } from "../src/platform/decky/decky-achievement-type-badge";
import { DeckyUpNextPinIcon } from "../src/platform/decky/decky-up-next-pin-icon";
import { createUpNextPinAction } from "../src/platform/decky/decky-up-next-pin-action";
import { achievementCompanionQamTheme, achievementCompanionAchievementRowRecipes, getQamCompactFocusControlStyle } from "../src/platform/decky/decky-qam-theme";
import { steamRecipes, steamTheme } from "../src/platform/decky/steam-theme";
import type { GameDetailSnapshot, NormalizedAchievement } from "../src/core/domain";

const modes = ["focus", "always", "hidden"] as const;
const achievement: NormalizedAchievement = { providerId: "steam", gameId: "1", achievementId: "one", title: "First target", description: "Original complete description.\n" + "Additional description text. ".repeat(40), classification: "progression", isUnlocked: false, metrics: [], badgeImageUrl: "original.png" };

test("description default/migration and all saved modes use the existing settings store", async () => {
  assert.equal(DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS.gamePageUpNextDescription, "focus");
  for (const value of [undefined, {}, { gamePageUpNextDescription: "invalid" }, { gamePageUpNextPreview: "always", theme: "ac-ember" }]) {
    assert.equal(normalizeAchievementCompanionSettings(value).gamePageUpNextDescription, "focus");
  }
  let disk: string | undefined;
  const store = { read: async () => disk, write: async (_key: string, value: string) => { disk = value; }, delete: async () => {} };
  for (const mode of modes) {
    const settings = { ...DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS, gamePageUpNextDescription: mode, gamePageUpNextPreview: "always" as const, theme: "ac-ember" as const, retroAchievementsAchievementMode: "hardcore" as const };
    assert.equal(await saveAchievementCompanionSettings(store, settings), true);
    assert.deepEqual(await loadAchievementCompanionSettings({ ...store }), settings, "a new store owner reads the saved mode and unrelated preferences");
  }
});

test("all nine display combinations separate preview eligibility from complete Steam/RA description visibility", () => {
  for (const preview of modes) for (const description of modes) for (const focused of [false, true]) for (const hovered of [false, true]) {
    const active = shouldShowNativeUpNextPreview(preview, focused, hovered, { pageVisible: true, badgeEnabled: true });
    assert.equal(active, preview === "always" || preview === "focus" && (focused || hovered));
    for (const providerId of ["steam", "retroachievements"]) for (const pinned of [false, true]) {
      const html = active ? renderToStaticMarkup(createElement(DeckyNativeUpNextPreviewCard, { target: { achievement: { ...achievement, providerId }, pinned }, presentation: nativeUpNextPresentation(description, focused, hovered) })) : "";
      const expanded = active && (description === "always" || description === "focus" && (focused || hovered));
      assert.equal(html.includes("data-ac-up-next-description"), expanded);
      if (expanded) {
        assert.ok(html.includes(achievement.description!));
        assert.doesNotMatch(html.slice(html.indexOf("data-ac-up-next-description")), /line-clamp|text-overflow|overflow:hidden|max-height/);
      }
      for (const missing of [undefined, "", "   "]) {
        const compact = renderToStaticMarkup(createElement(DeckyNativeUpNextPreviewCard, { target: { achievement: { ...achievement, description: missing }, pinned }, presentation: nativeUpNextPresentation(description, focused, hovered) }));
        assert.doesNotMatch(compact, /data-ac-up-next-description/);
      }
    }
  }
});

test("description changes reuse a fresh canonical session and retain route/badge/Hidden guards", async () => {
  const snapshot: GameDetailSnapshot = { game: { providerId: "steam", gameId: "1", title: "Game", status: "in_progress", summary: { unlockedCount: 0, totalCount: 1 }, metrics: [] }, achievements: [achievement] };
  let requests = 0;
  const session = createNativeUpNextPreviewSession({ read: () => ({ status: "success", data: snapshot, isStale: false, isRefreshing: false }), load: async () => { requests++; throw new Error("unnecessary provider request"); } });
  for (const mode of ["focus", "always", "hidden", "always", "focus"] as const) {
    const state = await session.load();
    renderToStaticMarkup(createElement(DeckyNativeUpNextPreviewCard, { target: { achievement: state.data!.achievements[0]! }, presentation: nativeUpNextPresentation(mode, false, true) }));
    assert.equal(shouldShowNativeUpNextPreview("hidden", true, true), false);
    assert.equal(shouldShowNativeUpNextPreview("always", true, true, { pageVisible: false, badgeEnabled: true }), false);
    assert.equal(shouldShowNativeUpNextPreview("always", true, true, { pageVisible: true, badgeEnabled: false }), false);
  }
  assert.equal(requests, 0);
});

test("the preview stays aligned to the badge after a scaled native page settles", () => {
  // Steam measured this page during its hero transition and later restored the badge to x=32.
  const badge = { left: 51.4, top: 66.4, right: 249.2, bottom: 108.2 };
  const hero = { left: 20, top: 10, right: 830, bottom: 403 };
  const viewport = { width: 854, height: 534 };
  const size = { width: 197.8, height: 52 };
  const preview = placeNativeUpNextPreview(badge, hero, viewport, size, []);
  assert.ok(preview);
  const offset = toNativeUpNextBadgeOffset(preview, badge, 0.95, 0.95);
  const settledBadge = { left: 32, top: 56, bottom: 100 };
  assert.equal(settledBadge.left + offset.left, settledBadge.left);
  assert.ok(Math.abs(settledBadge.top + offset.top - settledBadge.bottom - 10.53) < 0.01);

  const obstacle = { left: 50, top: 111, right: 250, bottom: 171 };
  const alternative = placeNativeUpNextPreview(badge, hero, viewport, size, [obstacle]);
  assert.ok(alternative);
  assert.notEqual(alternative.left, preview.left);
  const alternativeOffset = toNativeUpNextBadgeOffset(alternative, badge, 0.95, 0.95);
  assert.ok(Math.abs(badge.left + alternativeOffset.left * 0.95 - alternative.left) < 0.001);
});

test("measured long-description fallback retries the same badge-relative placement and restores expansion after resize", () => {
  const description = { hidden: false };
  let expandedHeight = 600;
  const card = { querySelector: () => description, getBoundingClientRect: () => ({ width: 232, height: description.hidden ? 44 : expandedHeight }) } as unknown as HTMLElement;
  const badge = { left: 20, top: 20, right: 252, bottom: 78 };
  const hero = { left: 0, top: 0, right: 800, bottom: 350 };
  const viewport = { width: 800, height: 500 };
  const measure = () => measureNativeUpNextPreviewPlacement(card, (size) => placeNativeUpNextPreview(badge, hero, viewport, size, []));
  const compact = measure();
  assert.ok(compact); assert.equal(description.hidden, true); assert.equal(compact.right - compact.left, 232);
  expandedHeight = 110;
  const full = measure();
  assert.ok(full); assert.equal(description.hidden, false); assert.equal(full.bottom - full.top, 110);
  assert.equal(measureNativeUpNextPreviewPlacement(card, () => undefined), undefined, "only an unsafe compact card loses the entire indication");
  assert.equal(measureNativeUpNextPreviewPlacement({ querySelector: () => null, getBoundingClientRect: () => ({ width: 232, height: 44 }) } as unknown as HTMLElement, () => compact), compact);
});

test("Plugin Settings exposes the reactive description setting directly after preview", async () => {
  const [settings, preview, placement] = await Promise.all(["decky-plugin-settings-modal.tsx", "decky-native-up-next-preview.tsx", "decky-native-badge-companion-placement.ts"].map((file) => readFile(new URL(`../src/platform/decky/${file}`, import.meta.url), "utf8")));
  assert.match(settings, /label=\{t\("qamUpNextPreview"\)\}[^\n]+\n\s*<GamePageUpNextDisplayDropdown label=\{t\("qamAchievementDescription"\)\} setting="gamePageUpNextDescription"/);
  assert.match(preview, /nativeUpNextPresentation\(settings.gamePageUpNextDescription, focused, hovered\)/);
  assert.match(preview, /useNativeBadgeCompanionPlacement\(badge, active && target !== undefined, target\?\.achievement, presentation\)/);
  assert.match(placement, /\[active, badge, content, layout, settings\.gamePageAchievementBadgePosition,/);
  assert.doesNotMatch(preview, /useQuickAccessVisible|createPortal|document\.body|setInterval/);
});
