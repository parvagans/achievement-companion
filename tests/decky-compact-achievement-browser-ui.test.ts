import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  getSupportedCompactAchievementSorts,
  matchesCompactAchievementFilter,
  matchesCompactAchievementModeFilter,
  matchesCompactAchievementSearch,
  normalizeCompactAchievementSearchText,
  sortCompactAchievementRows,
  type CompactAchievementRowViewModel,
} from "../src/platform/decky/decky-compact-achievement-model";
import * as pageState from "../src/platform/decky/decky-compact-achievement-page-state";
import { loadLocalComponent } from "./helpers/render-decky-component";

const controlsSource = readFileSync(
  "src/platform/decky/decky-compact-achievement-browser-controls.tsx",
  "utf8",
);
const listSource = readFileSync(
  "src/platform/decky/decky-compact-achievement-list.tsx",
  "utf8",
);
const bootstrapSource = readFileSync("src/platform/decky/bootstrap.tsx", "utf8");

function row(
  achievementId: string,
  title: string,
  overrides: Partial<CompactAchievementRowViewModel> = {},
): CompactAchievementRowViewModel {
  const description = overrides.description;
  return {
    achievementId,
    title,
    ...(description === undefined ? {} : { description }),
    isUnlocked: overrides.isUnlocked ?? false,
    statusText: overrides.statusText ?? "Locked",
    searchText: normalizeCompactAchievementSearchText(
      description === undefined ? title : `${title}\n${description}`,
    ),
    metadata: overrides.metadata ?? [],
    metadataPlacement: overrides.metadataPlacement ?? "rail",
    tone: overrides.tone ?? "locked",
    ...overrides,
  };
}

test("Quick Access mounts achievement rows in batches as controller focus advances", () => {
  for (const providerId of ["steam", "retroachievements"] as const) {
    const entries = Array.from({ length: 55 }, (_, index) => row(String(index), `Achievement ${index}`));
    const state: unknown[] = [];
    let hook = 0;
    const { exports, controls } = loadLocalComponent("src/platform/decky/decky-compact-achievement-list.tsx", {
      react: {
        ...React,
        useLayoutEffect: () => {},
        useEffect: () => {},
        useRef<T>(initial: T) {
          const index = hook++;
          if (!(index in state)) state[index] = { current: initial };
          return state[index] as { current: T };
        },
        useState<T>(initial: T | (() => T)) {
          const index = hook++;
          if (!(index in state)) state[index] = typeof initial === "function" ? (initial as () => T)() : initial;
          return [state[index] as T, (next: T | ((previous: T) => T)) => {
            state[index] = typeof next === "function" ? (next as (previous: T) => T)(state[index] as T) : next;
          }];
        },
      },
      "./assets/check-circle.svg": "",
      "./decky-text-field": {},
      "./decky-game-artwork": {},
      "./decky-achievement-type-badge": {},
      "./decky-focus-scroll": {},
      "./decky-compact-achievement-browser-controls": {},
      "./decky-compact-achievement-page-state": pageState,
      "./decky-steam-gamepad-focus": {},
      "./decky-steam-achievement-status-icon": {},
      "./decky-steam-icons": {},
      "./decky-qam-browse-ui": {
        centerDeckyQamBrowseTarget: () => {},
        DeckyQamBrowseArtwork: () => null,
        DeckyQamBrowseButton: () => null,
        DeckyQamBrowseHeader: () => null,
        DeckyQamBrowseStyles: () => null,
      },
      "./decky-qam-states": {},
      "./decky-qam-design-icon": { DeckyQamDesignIcon: () => null },
      "./decky-responsive-surface": { useDeckyResponsiveSurface: () => undefined },
      "./decky-game-overview-preferences": { useDeckyGameOverviewPreferences: () => ({ canPin: false, pinnedAchievementIds: [] }) },
      "./decky-settings": { useDeckySettings: () => ({ theme: "ac-steam" }) },
      "./native-localization": { nativeSteamText: (key: string) => key, formatNativeSteamNumber: String },
    });

    const renderRows = () => {
      hook = 0;
      controls.length = 0;
      const markup = renderToStaticMarkup(React.createElement(exports.DeckyCompactAchievementList, {
        embedded: false,
        model: {
          providerId, gameId: "paging-test", gameTitle: "Paging test", rows: entries,
          supportsModeFilter: providerId === "retroachievements", initialVisibleCount: 55,
        },
        onBack: () => {}, onOpenAchievement: () => {}, qamSnapshot: { achievements: [] },
      }));
      assert.match(markup, /qamGamesAll \(55\)/u);
      return controls.filter(control => control["data-ac-qam-browse-row"] !== undefined);
    };

    const event = { currentTarget: null };
    let rows = renderRows();
    assert.equal(rows.length, 24);
    rows[20].onGamepadFocus(event);
    rows[21].onGamepadFocus(event);
    rows = renderRows();
    assert.equal(rows.length, 48, "focus events from the same rendered batch append only one page");
    rows[47].onGamepadFocus(event);
    rows = renderRows();
    assert.deepEqual(rows.map(control => control["data-achievement-companion-compact-achievement-id"]), entries.map(entry => entry.achievementId));
    rows[54].onGamepadFocus(event);
    assert.equal(renderRows().length, 55);
    state.length = 0;
    assert.equal(renderRows()[54]["data-achievement-companion-compact-achievement-id"], "54", "the saved row is mounted on return");

    state.length = 0;
    pageState.resetDeckyCompactAchievementPageState();
    pageState.requestDeckyCompactAchievementReveal(providerId, "paging-test", "34");
    rows = renderRows();
    assert.equal(rows.length, 48, "a deep link opens the batch containing its target");
    assert.equal(rows[34]["data-achievement-companion-compact-achievement-id"], "34");
  }
  pageState.resetDeckyCompactAchievementPageState();
});

test("QAM achievement browser uses one native search and Sort & View toolbar", () => {
  assert.match(controlsSource, /TextField/u);
  assert.match(controlsSource, /placeholder="Search achievements…"/u);
  assert.match(controlsSource, /aria-label="Search achievements"/u);
  assert.match(controlsSource, /bShowClearAction=\{query\.length > 0\}/u);
  assert.match(controlsSource, /flow-children="left-right"/u);
  assert.match(controlsSource, /<span>Sort &amp; View<\/span>/u);
  assert.doesNotMatch(controlsSource, />View\s*&amp;\s*View</u);
});

test("Sort & View is a native compact popup with independent sections and focus return", () => {
  assert.match(controlsSource, /showContextMenu\(/u);
  assert.match(controlsSource, /<MenuGroup label="SORT BY">/u);
  assert.match(controlsSource, /<MenuSeparator \/>/u);
  assert.match(controlsSource, /<MenuGroup label="DISPLAY">/u);
  assert.match(controlsSource, /selected=\{sort === option\.value\}/u);
  assert.match(controlsSource, /selected=\{displayMode === option\.value\}/u);
  assert.match(controlsSource, /beginDeckyCompactPopup\(\)/u);
  assert.match(controlsSource, /releasePopupRef\.current\?\.\(\)/u);
  assert.match(controlsSource, /requestDeckySteamGamepadFocusAfterMount\(triggerRef\.current\)/u);
  assert.match(controlsSource, /\{ bModal: true, bFitToWindow: true, bShiftToFitWindow: true \}/u);
});

test("browser presents game context without a redundant provider badge", () => {
  const headingIndex = listSource.indexOf("<h2 style={getHeadingStyle(isSteam)}>Achievements</h2>");
  const gameTitleIndex = listSource.indexOf("aria-label={`Game: ${model.gameTitle}`}");
  const filtersIndex = listSource.indexOf("aria-label=\"Achievement filters\"");
  assert.ok(headingIndex >= 0);
  assert.ok(gameTitleIndex > headingIndex);
  assert.ok(filtersIndex > gameTitleIndex);
  assert.match(listSource, /title=\{model\.gameTitle\}/u);
  assert.doesNotMatch(listSource, /DeckyProviderBadge|provider-badge|Steam icon and Steam label/u);
});

test("compact presentation keeps two-line titles and removes only description and timestamp", () => {
  assert.match(listSource, /minHeight: compact \? 58 : undefined/u);
  assert.match(listSource, /WebkitLineClamp: 2/u);
  assert.match(listSource, /displayMode === "detailed" && model\.description !== undefined/u);
  assert.match(listSource, /displayMode === "detailed" && model\.timestampText !== undefined/u);
  assert.match(listSource, /model\.metadata\.map/u);
  assert.match(listSource, /model\.stateIndicator/u);
  assert.match(listSource, /DeckyAchievementTypeBadge/u);
});

test("search composes with RetroAchievements mode and status filters", () => {
  const rows = [
    row("hardcore-portal", "Portal Champion", {
      description: "Finish every chamber.",
      isUnlocked: true,
      statusText: "Unlocked",
      unlockMode: "hardcore",
      tone: "hardcore",
    }),
    row("softcore-portal", "Portal Tourist", {
      description: "Visit the test chambers.",
      isUnlocked: true,
      statusText: "Unlocked",
      unlockMode: "softcore",
      tone: "softcore",
    }),
    row("locked-portal", "Portal Master", {
      description: "Complete the final portal challenge.",
    }),
    row("hardcore-other", "Speed Runner", {
      description: "Finish quickly.",
      isUnlocked: true,
      statusText: "Unlocked",
      unlockMode: "hardcore",
      tone: "hardcore",
    }),
  ];

  const apply = (mode: "all" | "hardcore" | "softcore", status: "all" | "unlocked" | "locked", query: string) =>
    rows.filter((candidate) =>
      matchesCompactAchievementModeFilter(candidate, mode)
      && matchesCompactAchievementFilter(candidate, status)
      && matchesCompactAchievementSearch(candidate, query));

  assert.deepEqual(apply("hardcore", "unlocked", "portal").map(({ achievementId }) => achievementId), [
    "hardcore-portal",
  ]);
  assert.deepEqual(apply("softcore", "unlocked", "test chambers").map(({ achievementId }) => achievementId), [
    "softcore-portal",
  ]);
  assert.deepEqual(apply("hardcore", "locked", "portal").map(({ achievementId }) => achievementId), [
    "locked-portal",
  ]);
  assert.equal(apply("hardcore", "unlocked", "").length, 2);
});

test("sort availability follows real metadata and missing values remain last", () => {
  const rows = [
    row("complete", "Complete", { rarityPercent: 8, pointsValue: 12, unlockedAt: 500 }),
    row("rarity-only", "Rarity", { rarityPercent: 2 }),
    row("missing", "Missing"),
  ];
  const supported = getSupportedCompactAchievementSorts(rows);
  assert.ok(supported.includes("rarity-asc"));
  assert.ok(supported.includes("points-desc"));
  assert.ok(supported.includes("recently-unlocked"));
  assert.deepEqual(sortCompactAchievementRows(rows, "rarity-asc").map(({ achievementId }) => achievementId), [
    "rarity-only", "complete", "missing",
  ]);
  assert.deepEqual(sortCompactAchievementRows(rows, "points-desc").map(({ achievementId }) => achievementId), [
    "complete", "rarity-only", "missing",
  ]);
  assert.deepEqual(sortCompactAchievementRows(rows, "recently-unlocked").map(({ achievementId }) => achievementId), [
    "complete", "rarity-only", "missing",
  ]);
  assert.deepEqual(getSupportedCompactAchievementSorts([row("plain", "Plain")]), [
    "default", "name-asc", "name-desc",
  ]);
});

test("Up Next list navigation requests a temporary reveal without resetting browser state", () => {
  assert.ok((bootstrapSource.match(/requestDeckyCompactAchievementReveal\(/gu) ?? []).length >= 2);
  assert.ok((bootstrapSource.match(/clearDeckyCompactAchievementRevealRequest\(/gu) ?? []).length >= 2);
  assert.doesNotMatch(bootstrapSource, /writeDeckyCompactAchievementPageState/u);
  assert.match(listSource, /const visibleRows = revealOverrideActive && revealTarget !== undefined \? browseRows\.filter\(row => row\.achievementId === revealTarget\.achievementId\) : sortedRows/u);
  assert.match(listSource, /Showing selected achievement/u);
  assert.match(listSource, /if \(revealRequestRef\.current\?\.achievementId === achievementId\) return/u);
  assert.match(listSource, /clearDeckyCompactAchievementRevealRequest\(model\.providerId, model\.gameId, request\.requestId\)/u);
});

test("Quick Access keeps hidden locked rows concealed until explicitly revealed", () => {
  assert.match(listSource, /!a.isUnlocked && a.metrics.some/u);
  assert.match(listSource, /title: t\("hiddenAchievement"\), description: t\("revealHiddenAchievement"\), searchText: ""/u);
  assert.match(listSource, /browseRows.filter/u);
  assert.match(listSource, /t\("showHiddenAchievements"\)/u);
});
