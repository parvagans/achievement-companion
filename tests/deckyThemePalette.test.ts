import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ACHIEVEMENT_COMPANION_THEME_OPTIONS } from "../src/core/settings";
import { DECKY_LOADING_COLORS, DECKY_LOADING_PAGE_BACKGROUND } from "../src/platform/decky/decky-brand-colors";
import { achievementCompanionQamTheme } from "../src/platform/decky/decky-qam-theme";
import { raRecipes, raTheme } from "../src/platform/decky/ra-theme";
import { steamTheme } from "../src/platform/decky/steam-theme";
import { retainDeckyDocumentStyles } from "../src/platform/decky/decky-document-styles";
import { getDeckySettingsStylesCss } from "../src/platform/decky/decky-settings-styles";
import { getDeckyFullscreenActionStylesCss } from "../src/platform/decky/decky-full-screen-action-styles";

test("retained styles have one owner-counted sheet per document and clean up on last release", () => {
  const makeDocument = () => {
    const children: unknown[] = [];
    const document = {
      head: { appendChild: (style: unknown) => children.push(style) },
      createElement: () => {
        const style = { dataset: {}, textContent: "", remove: () => children.splice(children.indexOf(style), 1) };
        return style;
      },
    } as unknown as Document;
    return { document, children };
  };
  const first = makeDocument();
  const second = makeDocument();
  const releaseA = retainDeckyDocumentStyles(first.document, "focus", "focus-css");
  const releaseB = retainDeckyDocumentStyles(first.document, "focus", "focus-css");
  const releaseC = retainDeckyDocumentStyles(second.document, "focus", "focus-css");
  assert.equal(first.children.length, 1);
  assert.equal(second.children.length, 1);
  releaseA();
  releaseA();
  assert.equal(first.children.length, 1);
  releaseB();
  assert.equal(first.children.length, 0);
  assert.equal(second.children.length, 1);
  releaseC();
  assert.equal(second.children.length, 0);
});

test("settings selectors stay route scoped and chips use palette text in every state", () => {
  for (const rule of getDeckySettingsStylesCss().trim().split("\n")) {
    assert.ok(rule.startsWith(":is(.ac-steam-settings-page,.ac-ra-fullscreen-settings-page,.ac-provider-about-page)"));
  }
  const css = getDeckyFullscreenActionStylesCss();
  const chips = css.slice(0, css.indexOf("[data-ac-steam-theme]"));
  assert.match(chips, /color: var\(--ac-text-primary/u);
  assert.doesNotMatch(chips, /color: (?:#fff|rgba\(255)/u);
});
import {
  AC_ARCADE_THEME_VARIABLES,
  AC_AURORA_THEME_VARIABLES,
  AC_CARBON_THEME_VARIABLES,
  AC_DUNE_THEME_VARIABLES,
  AC_EMBER_THEME_VARIABLES,
  AC_GALAXY_THEME_VARIABLES,
  AC_GROVE_THEME_VARIABLES,
  AC_HALLOWEEN_THEME_VARIABLES,
  AC_NEON_THEME_VARIABLES,
  AC_ONYX_THEME_VARIABLES,
  AC_PAPER_THEME_VARIABLES,
  AC_POCKET_LCD_THEME_VARIABLES,
  AC_RA_CLASSIC_THEME_VARIABLES,
  AC_ROSEWOOD_THEME_VARIABLES,
  AC_SOLARIZED_THEME_VARIABLES,
  AC_STEAM_THEME_VARIABLES,
  AC_TERMINAL_THEME_VARIABLES,
  AC_VELVET_THEME_VARIABLES,
  applyAchievementCompanionTheme,
  achievementCompanionThemeUsesDarkText,
  clearAchievementCompanionThemes,
} from "../src/platform/decky/decky-theme-palette";

test("saved Neon retains its original branded palette while Arcade is separate", () => {
  assert.equal(AC_NEON_THEME_VARIABLES["--ac-background"], DECKY_LOADING_COLORS.navy);
  assert.equal(AC_NEON_THEME_VARIABLES["--ac-page"], DECKY_LOADING_PAGE_BACKGROUND);
  assert.equal(AC_NEON_THEME_VARIABLES["--ac-accent"], DECKY_LOADING_COLORS.cyan);
  assert.equal(AC_NEON_THEME_VARIABLES["--ac-accent-strong"], DECKY_LOADING_COLORS.magenta);
  assert.equal(AC_ARCADE_THEME_VARIABLES["--ac-background"], "#100B20");
  assert.equal(AC_ARCADE_THEME_VARIABLES["--ac-accent"], "#FF4DCC");
  assert.equal(AC_ARCADE_THEME_VARIABLES["--ac-accent-strong"], "#3DEBFF");
  assert.match(achievementCompanionQamTheme.color.accent, /#2bc3f2/u);
  assert.equal(Object.hasOwn(AC_NEON_THEME_VARIABLES, "--ac-success"), false);
  assert.equal(Object.hasOwn(AC_NEON_THEME_VARIABLES, "--ac-hardcore"), false);
});

test("compact QAM typography uses the approved heading scale", () => {
  assert.equal(achievementCompanionQamTheme.type.compact.heading, 14);
  assert.equal(steamTheme.type.compact.heading, 14);
  assert.equal(raTheme.type.compact.heading, 14);
});

test("new palette roles match the requested eight-color theme specifications", () => {
  const specifications = [
    [AC_EMBER_THEME_VARIABLES, ["#111315", "#1D2023", "#2C3032", "#414345", "#FF743D", "#FFC05A", "#F5F0EA", "#B8B1A9"]],
    [AC_ARCADE_THEME_VARIABLES, ["#100B20", "#1D1434", "#30234D", "#574474", "#FF4DCC", "#3DEBFF", "#F6F0FF", "#BCAED0"]],
    [AC_TERMINAL_THEME_VARIABLES, ["#080D09", "#111914", "#1C2A1F", "#34523A", "#78EE8A", "#C0F77B", "#E4F5E5", "#9DC7A4"]],
    [AC_ONYX_THEME_VARIABLES, ["#0D0D0F", "#1A1A1D", "#29282B", "#403A32", "#D9B66E", "#A88B58", "#F4F0E8", "#B9AFA0"]],
    [AC_RA_CLASSIC_THEME_VARIABLES, ["#151515", "#222222", "#313131", "#444444", "#58A6E7", "#DDB63E", "#F0F0EF", "#B8B8B8"]],
    [AC_STEAM_THEME_VARIABLES, ["#171A21", "#1B2838", "#2A475E", "#3A5368", "#66C0F4", "#1A9FFF", "#E6F0F7", "#A9BCCB"]],
    [AC_AURORA_THEME_VARIABLES, ["#0C1720", "#12242B", "#1B3540", "#31505B", "#52E0C4", "#AD91F3", "#EAF6F5", "#A3B9BC"]],
    [AC_ROSEWOOD_THEME_VARIABLES, ["#1B1118", "#2C1B25", "#3A2532", "#644152", "#DE879F", "#C9A0AE", "#FFF1F4", "#C7A9B5"]],
    [AC_DUNE_THEME_VARIABLES, ["#F7F0E2", "#EFE2CC", "#E4D2B5", "#BFA98B", "#986141", "#52736C", "#30271E", "#726253"]],
    [AC_SOLARIZED_THEME_VARIABLES, ["#002B36", "#073642", "#155164", "#586E75", "#B58900", "#2AA198", "#EEE8D5", "#93A1A1"]],
    [AC_POCKET_LCD_THEME_VARIABLES, ["#D7E2A5", "#BACB84", "#9FB66C", "#708252", "#405A3A", "#66763F", "#253421", "#526B48"]],
  ] as const;
  for (const [theme, colors] of specifications) {
    assert.deepEqual([
      theme["--ac-background"], theme["--ac-surface"], theme["--ac-surface-raised"],
      theme["--ac-border-subtle"], theme["--ac-accent"], theme["--ac-accent-strong"],
      theme["--ac-text-primary"], theme["--ac-text-muted"],
    ], colors);
  }
});

test("alternate themes cover every shared role without redefining provider status colors", () => {
  assert.deepEqual(ACHIEVEMENT_COMPANION_THEME_OPTIONS, [
    "ac-arcade", "ac-aurora", "ac-blue", "ac-carbon", "ac-dune", "ac-ember", "ac-galaxy", "ac-grove",
    "ac-halloween", "ac-neon", "ac-onyx", "ac-paper", "ac-pocket-lcd", "ac-ra-classic", "ac-rosewood",
    "ac-solarized", "ac-steam", "ac-terminal", "ac-velvet",
  ]);
  const expectedKeys = Object.keys(AC_NEON_THEME_VARIABLES).sort();
  for (const variables of [AC_ARCADE_THEME_VARIABLES, AC_AURORA_THEME_VARIABLES, AC_CARBON_THEME_VARIABLES, AC_DUNE_THEME_VARIABLES, AC_EMBER_THEME_VARIABLES, AC_GALAXY_THEME_VARIABLES, AC_GROVE_THEME_VARIABLES, AC_HALLOWEEN_THEME_VARIABLES, AC_ONYX_THEME_VARIABLES, AC_PAPER_THEME_VARIABLES, AC_POCKET_LCD_THEME_VARIABLES, AC_RA_CLASSIC_THEME_VARIABLES, AC_ROSEWOOD_THEME_VARIABLES, AC_SOLARIZED_THEME_VARIABLES, AC_STEAM_THEME_VARIABLES, AC_TERMINAL_THEME_VARIABLES, AC_VELVET_THEME_VARIABLES]) {
    assert.deepEqual(Object.keys(variables).sort(), expectedKeys);
    assert.equal(Object.hasOwn(variables, "--ac-hardcore"), false);
    assert.equal(Object.hasOwn(variables, "--ac-softcore"), false);
    assert.equal(Object.hasOwn(variables, "--ac-unlocked"), false);
  }
  assert.equal(AC_CARBON_THEME_VARIABLES["--ac-background"], "#08090b");
  assert.equal(AC_EMBER_THEME_VARIABLES["--ac-background"], "#111315");
  assert.equal(AC_GROVE_THEME_VARIABLES["--ac-background"], "#0b1511");
  assert.equal(AC_GALAXY_THEME_VARIABLES["--ac-background"], "#080B1C");
  assert.equal(AC_HALLOWEEN_THEME_VARIABLES["--ac-background"], "#0D0914");
  assert.equal(AC_ONYX_THEME_VARIABLES["--ac-background"], "#0D0D0F");
  assert.equal(AC_PAPER_THEME_VARIABLES["--ac-background"], "#15130f");
  assert.equal(AC_RA_CLASSIC_THEME_VARIABLES["--ac-background"], "#151515");
  assert.equal(AC_STEAM_THEME_VARIABLES["--ac-background"], "#171A21");
  assert.equal(AC_TERMINAL_THEME_VARIABLES["--ac-background"], "#080D09");
  assert.equal(AC_VELVET_THEME_VARIABLES["--ac-background"], "#140b12");
  assert.equal(achievementCompanionThemeUsesDarkText("ac-dune"), true);
  assert.equal(achievementCompanionThemeUsesDarkText("ac-pocket-lcd"), true);
  assert.equal(achievementCompanionThemeUsesDarkText("ac-aurora"), false);
  assert.equal(achievementCompanionThemeUsesDarkText("ac-blue"), false);
  assert.match(achievementCompanionQamTheme.surface.progressFill, /--ac-progress-fill/u);
  assert.match(achievementCompanionQamTheme.surface.xpFill, /--ac-xp-fill/u);
});

test("theme switching applies and removes only AC variables", () => {
  const values = new Map<string, string>();
  const dataset: Record<string, string> = {};
  const ownerDocument = {
    documentElement: {
      dataset,
      style: {
        setProperty(name: string, value: string) { values.set(name, value); },
        removeProperty(name: string) { values.delete(name); },
      },
    },
  } as unknown as Document;

  values.set("--ac-foreground-rgb", "23, 43, 59");
  applyAchievementCompanionTheme(ownerDocument, "ac-neon");
  assert.equal(values.has("--ac-foreground-rgb"), false);
  assert.equal(values.get("--ac-accent-strong"), DECKY_LOADING_COLORS.magenta);
  assert.equal(dataset["acTheme"], "ac-neon");
  applyAchievementCompanionTheme(ownerDocument, "ac-arcade");
  assert.equal(values.get("--ac-accent-strong"), "#3DEBFF");
  assert.equal(dataset["acTheme"], "ac-arcade");
  applyAchievementCompanionTheme(ownerDocument, "ac-carbon");
  assert.equal(values.get("--ac-accent"), AC_CARBON_THEME_VARIABLES["--ac-accent"]);
  assert.equal(values.size, Object.keys(AC_CARBON_THEME_VARIABLES).length);
  assert.equal(dataset["acTheme"], "ac-carbon");
  applyAchievementCompanionTheme(ownerDocument, "ac-ember");
  assert.equal(values.get("--ac-accent"), AC_EMBER_THEME_VARIABLES["--ac-accent"]);
  assert.equal(values.get("--ac-progress-fill"), AC_EMBER_THEME_VARIABLES["--ac-progress-fill"]);
  assert.equal(dataset["acTheme"], "ac-ember");
  applyAchievementCompanionTheme(ownerDocument, "ac-grove");
  assert.equal(values.get("--ac-accent"), AC_GROVE_THEME_VARIABLES["--ac-accent"]);
  assert.equal(dataset["acTheme"], "ac-grove");
  applyAchievementCompanionTheme(ownerDocument, "ac-halloween");
  assert.equal(values.get("--ac-page"), AC_HALLOWEEN_THEME_VARIABLES["--ac-page"]);
  applyAchievementCompanionTheme(ownerDocument, "ac-galaxy");
  assert.equal(values.get("--ac-page"), AC_GALAXY_THEME_VARIABLES["--ac-page"]);
  assert.equal(values.get("--ac-accent"), AC_GALAXY_THEME_VARIABLES["--ac-accent"]);
  assert.equal(values.size, Object.keys(AC_NEON_THEME_VARIABLES).length);
  assert.equal(dataset["acTheme"], "ac-galaxy");
  for (const [id, variables] of [
    ["ac-aurora", AC_AURORA_THEME_VARIABLES], ["ac-dune", AC_DUNE_THEME_VARIABLES],
    ["ac-onyx", AC_ONYX_THEME_VARIABLES], ["ac-pocket-lcd", AC_POCKET_LCD_THEME_VARIABLES],
    ["ac-ra-classic", AC_RA_CLASSIC_THEME_VARIABLES], ["ac-rosewood", AC_ROSEWOOD_THEME_VARIABLES],
    ["ac-solarized", AC_SOLARIZED_THEME_VARIABLES], ["ac-steam", AC_STEAM_THEME_VARIABLES],
    ["ac-terminal", AC_TERMINAL_THEME_VARIABLES],
  ] as const) {
    applyAchievementCompanionTheme(ownerDocument, id);
    assert.equal(values.get("--ac-accent"), variables["--ac-accent"]);
    assert.equal(values.get("--ac-loading-ring"), variables["--ac-loading-ring"]);
    assert.equal(dataset["acTheme"], id);
  }
  applyAchievementCompanionTheme(ownerDocument, "ac-paper");
  assert.equal(values.get("--ac-loading-ring"), AC_PAPER_THEME_VARIABLES["--ac-loading-ring"]);
  assert.equal(dataset["acTheme"], "ac-paper");
  applyAchievementCompanionTheme(ownerDocument, "ac-velvet");
  assert.equal(values.get("--ac-accent"), AC_VELVET_THEME_VARIABLES["--ac-accent"]);
  assert.equal(dataset["acTheme"], "ac-velvet");
  applyAchievementCompanionTheme(ownerDocument, "ac-blue");
  assert.equal(values.size, 0);
  assert.equal(dataset["acTheme"], "ac-blue");
  applyAchievementCompanionTheme(ownerDocument, "ac-carbon");
  clearAchievementCompanionThemes();
  assert.equal(values.size, 0);
  assert.equal(dataset["acTheme"], undefined);

  values.set("--steam-host-color", "#fff");
  applyAchievementCompanionTheme(ownerDocument, "ac-steam");
  assert.equal(values.get("--ac-background"), AC_STEAM_THEME_VARIABLES["--ac-background"]);
  applyAchievementCompanionTheme(ownerDocument, "ac-steam-decky");
  assert.equal(dataset["acTheme"], "ac-steam-decky");
  assert.deepEqual([...values], [["--steam-host-color", "#fff"]]);

  applyAchievementCompanionTheme(ownerDocument, "ac-steam");
  assert.equal(values.get("--ac-background"), AC_STEAM_THEME_VARIABLES["--ac-background"]);
  applyAchievementCompanionTheme(ownerDocument, "ac-steam-decky");
  clearAchievementCompanionThemes();
  assert.equal(dataset["acTheme"], undefined);
  assert.deepEqual([...values], [["--steam-host-color", "#fff"]]);
});

test("Halloween and Galaxy retain readable text and distinct focus over raised surfaces", () => {
  const luminance = (hex: string): number => {
    const channels = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255);
    const linear = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    return linear[0]! * 0.2126 + linear[1]! * 0.7152 + linear[2]! * 0.0722;
  };
  const contrast = (a: string, b: string): number => {
    const values = [luminance(a), luminance(b)].sort((left, right) => right - left);
    return (values[0]! + 0.05) / (values[1]! + 0.05);
  };
  for (const theme of [AC_HALLOWEEN_THEME_VARIABLES, AC_GALAXY_THEME_VARIABLES]) {
    assert.ok(contrast(theme["--ac-text-primary"], theme["--ac-surface-raised"]) >= 7);
    assert.ok(contrast(theme["--ac-text-muted"], theme["--ac-surface-raised"]) >= 4.5);
    assert.ok(contrast(theme["--ac-focus-border"], theme["--ac-surface-raised"]) >= 4.5);
    assert.notEqual(theme["--ac-focus-shadow"], theme["--ac-card"]);
  }
  assert.notEqual(AC_HALLOWEEN_THEME_VARIABLES["--ac-page"], AC_ARCADE_THEME_VARIABLES["--ac-page"]);
  assert.notEqual(AC_GALAXY_THEME_VARIABLES["--ac-page"], AC_NEON_THEME_VARIABLES["--ac-page"]);
});

test("Arcade focus, activity, and calendar colors flow through shared theme roles", () => {
  assert.equal(AC_ARCADE_THEME_VARIABLES["--ac-calendar-4"], "#FF4DCC");
  assert.equal(AC_NEON_THEME_VARIABLES["--ac-calendar-4"], DECKY_LOADING_COLORS.magenta);
  assert.match(achievementCompanionQamTheme.focus.primaryBorder, /--ac-focus-primary-border/u);
  assert.match(achievementCompanionQamTheme.focus.calendarDayShadow, /--ac-focus-calendar-day-shadow/u);
  assert.match(achievementCompanionQamTheme.surface.activityTrendFill, /--ac-activity-trend-fill/u);
  assert.match(achievementCompanionQamTheme.color.primaryActionBorder, /--ac-primary-action-border/u);

  const activitySource = readFileSync("src/platform/decky/decky-steam-full-screen-activity-dashboard.tsx", "utf8")
    + readFileSync("src/platform/decky/decky-full-screen-activity-analytics.tsx", "utf8");
  const achievementRowSource = readFileSync("src/platform/decky/decky-full-screen-achievement-row.tsx", "utf8");
  const actionCssSource = readFileSync("src/platform/decky/decky-full-screen-action-styles.ts", "utf8");
  assert.match(activitySource, /ACTIVITY_CALENDAR_COLORS: Record<SteamActivityCalendarIntensity, string> = qamActivityCalendarColors/u);
  assert.match(activitySource, /steamTheme\.surface\.activityTrendFill/u);
  assert.match(activitySource, /steamTheme\.focus\.shadow/u);
  assert.match(achievementRowSource, /steamTheme\.focus\.border/u);
  assert.match(actionCssSource, /qamTheme\.focus\.primaryBorder/u);
  assert.doesNotMatch(actionCssSource, /border-color: rgba\(255, 255, 255, 0\.98\)/u);
});

test("ordinary icon, avatar, progress, footer, and loading chrome use centralized palette roles", () => {
  const shared = achievementCompanionQamTheme;
  assert.match(shared.decorative.iconFilter, /--ac-icon-filter/u);
  assert.match(shared.decorative.avatarBackground, /--ac-avatar-background/u);
  assert.match(shared.decorative.footerBackground, /--ac-footer-background/u);
  assert.match(shared.decorative.settingsSaveBackground, /--ac-settings-save-background/u);
  assert.match(shared.loading.page, /--ac-loading-page/u);
  assert.match(shared.loading.ring, /--ac-loading-ring/u);
  assert.match(shared.loading.deckIconFilter, /--ac-loading-deck-icon-filter/u);
  assert.equal(raTheme.iconFilter.primary, shared.decorative.iconFilter);
  assert.equal(steamTheme.iconFilter.accent, shared.decorative.iconFilter);
  assert.equal(raRecipes.progressFill.completion, shared.surface.progressFill);
  assert.equal(raRecipes.progressFill.xp, shared.surface.xpFill);

  const loadingBrand = readFileSync("src/platform/decky/decky-loading-brand.tsx", "utf8");
  const fullscreenLoading = readFileSync("src/platform/decky/decky-full-screen-loading-state.tsx", "utf8");
  const compactLoading = readFileSync("src/platform/decky/decky-compact-loading-state.tsx", "utf8");
  assert.match(loadingBrand, /qamTheme\.loading\.ring/u);
  assert.match(loadingBrand, /qamTheme\.loading\.deckIconFilter/u);
  assert.match(fullscreenLoading, /qamTheme\.loading\.page/u);
  assert.match(compactLoading, /achievementCompanionQamTheme\.loading\.page/u);
  assert.notEqual(AC_CARBON_THEME_VARIABLES["--ac-loading-ring"], AC_NEON_THEME_VARIABLES["--ac-loading-ring"]);
  assert.notEqual(AC_EMBER_THEME_VARIABLES["--ac-loading-page"], AC_NEON_THEME_VARIABLES["--ac-loading-page"]);
  for (const theme of [AC_ARCADE_THEME_VARIABLES, AC_AURORA_THEME_VARIABLES, AC_CARBON_THEME_VARIABLES, AC_DUNE_THEME_VARIABLES, AC_EMBER_THEME_VARIABLES, AC_GROVE_THEME_VARIABLES, AC_ONYX_THEME_VARIABLES, AC_PAPER_THEME_VARIABLES, AC_POCKET_LCD_THEME_VARIABLES, AC_RA_CLASSIC_THEME_VARIABLES, AC_ROSEWOOD_THEME_VARIABLES, AC_SOLARIZED_THEME_VARIABLES, AC_STEAM_THEME_VARIABLES, AC_TERMINAL_THEME_VARIABLES, AC_VELVET_THEME_VARIABLES]) {
    assert.doesNotMatch(Object.values(theme).join(" "), /#(?:08d5f5|147bff|2bc3f2)|rgba\(54,\s*185,\s*255/u);
  }
});

test("achievement details preserve semantic palette colors in a native popup", () => {
  const compactDetail = readFileSync("src/platform/decky/decky-achievement-detail-view.tsx", "utf8");
  const fullscreenDetail = readFileSync("src/platform/decky/decky-achievement-detail-modal.tsx", "utf8");
  const steamProfile = readFileSync("src/platform/decky/decky-steam-compact-profile.tsx", "utf8");
  const community = readFileSync("src/platform/decky/decky-full-screen-game-community-layout.tsx", "utf8");

  assert.match(compactDetail, /filter: achievementCompanionQamTheme\.decorative\.iconFilter/u);
  assert.match(fullscreenDetail, /background: "rgba\(255, 255, 255, \.06\)"/u);
  assert.match(fullscreenDetail, /raTheme\.color\.points[\s\S]*raTheme\.color\.retroPoints/u);
  assert.match(steamProfile, /color: steamTheme\.color\.accent/u);
  assert.match(community, /qamActivityCalendarColors\[1\]/u);
  assert.match(community, /qamActivityCalendarColors\[4\]/u);
  assert.match(community, /color: qamTheme\.color\.textPrimary/u);
  assert.equal(raTheme.color.retroPoints, achievementCompanionQamTheme.color.accent);

  for (const source of [compactDetail, fullscreenDetail, steamProfile, community]) {
    assert.doesNotMatch(source, /#(?:3ab7ff|69cfff|8ed7ff)|hue-rotate\(16[0-9]deg\)/iu);
  }
});
