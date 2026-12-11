import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const compactProfileSource = readFileSync(
  "src/platform/decky/decky-steam-compact-profile.tsx",
  "utf8",
);
const compactSettingsSource = readFileSync(
  "src/platform/decky/decky-steam-compact-settings.tsx",
  "utf8",
);
const compactRecentAchievementRowSource = readFileSync(
  "src/platform/decky/decky-compact-recent-achievement-row.tsx",
  "utf8",
);
const raCompactProfileSource = readFileSync(
  "src/platform/decky/decky-retroachievements-compact-profile.tsx",
  "utf8",
);
const compactLoadingSource = readFileSync(
  "src/platform/decky/decky-compact-loading-state.tsx",
  "utf8",
);
const dashboardSource = readFileSync("src/platform/decky/decky-dashboard-view.tsx", "utf8");
const bootstrapSource = readFileSync("src/platform/decky/bootstrap.tsx", "utf8");
const compactNavigationSource = readFileSync(
  "src/platform/decky/decky-compact-navigation.ts",
  "utf8",
);
const indexSource = readFileSync("src/index.tsx", "utf8");

test("Steam compact profile omits account level and member-since details", () => {
  assert.doesNotMatch(compactProfileSource, /xpProgressPercent|Steam level progress|Member since/u);
  assert.doesNotMatch(compactProfileSource, /steamAccountProgress/u);
});

test("Steam and RA QAM Recent Activity share the achievement-row treatment", () => {
  assert.match(compactProfileSource, /<DeckyCompactRecentAchievementRow/u);
  assert.match(raCompactProfileSource, /<DeckyCompactRecentAchievementRow/u);
  assert.match(compactRecentAchievementRowSource, /achievementCompanionAchievementRowRecipes\.surface\("compact", accentColor, focused\)/u);
  assert.match(compactRecentAchievementRowSource, /gridTemplateColumns: "40px minmax\(0, 1fr\) minmax\(68px, auto\)"/u);
  assert.match(compactRecentAchievementRowSource, /height: 88,/u);
  assert.match(compactRecentAchievementRowSource, /WebkitLineClamp: 2/u);
  assert.match(compactRecentAchievementRowSource, /alignItems: "center"/u);
  assert.match(compactRecentAchievementRowSource, /gap: 10/u);
  assert.match(compactRecentAchievementRowSource, /size=\{homeDensity \? 44 : 40\}/u);
  assert.match(compactRecentAchievementRowSource, /isSteam\s*\? steamTheme\.color\.unlocked/u);
  assert.doesNotMatch(compactRecentAchievementRowSource, /rewardGold/u);
  assert.match(compactRecentAchievementRowSource, /mode === "hardcore" \? raTheme\.color\.hardcore[\s\S]*mode === "softcore" \? raTheme\.color\.softcore : raTheme\.color\.unlocked/u);
  assert.match(compactRecentAchievementRowSource, /loadDeckyGameDetailState/u);
  assert.match(compactRecentAchievementRowSource, /loadDeckySteamHuntersGameData/u);
  assert.match(compactRecentAchievementRowSource, /steamHuntersAchievement\?\.points/u);
  assert.match(compactRecentAchievementRowSource, /if \(!isSteam \|\| \(baseMetadata\.points !== undefined && baseMetadata\.communityPercent !== undefined\)\) return undefined/u);
  assert.doesNotMatch(compactRecentAchievementRowSource, /getAchievementDetailCounts/u);
  assert.match(compactRecentAchievementRowSource, /achievementCompanionAchievementRowRecipes\.rarity\.fill\(communityPercent\)/u);
  assert.doesNotMatch(compactRecentAchievementRowSource, /DeckySteamAchievementStatusIcon/u);
  assert.match(compactRecentAchievementRowSource, /DeckySteamHuntersIcon/u);
  assert.doesNotMatch(compactRecentAchievementRowSource, /DeckyRetroAchievementsPointsIcon/u);
});

test("Steam and RetroAchievements Home apply the provider's Recently Played limit to the Continue rail", () => {
  assert.match(compactProfileSource, /useDeckySteamProviderConfig\(STEAM_PROVIDER_ID\)/u);
  assert.match(raCompactProfileSource, /useDeckyProviderConfig\(RETROACHIEVEMENTS_PROVIDER_ID\)/u);
  for (const source of [compactProfileSource, raCompactProfileSource]) {
    assert.match(source, /const recentlyPlayedCount = providerConfig\?\.recentlyPlayedCount \?\? settings\.recentlyPlayedCount/u);
    assert.match(source, /const homeGames = (?:snapshot\.)?recentlyPlayedGames\.filter\(\(game\) => game\.gameId !== heroGameId\)\.slice\(0, recentlyPlayedCount\)/u);
    assert.match(source, /title=\{t\("qamHomeContinue"\)\}>[\s\S]*?homeGames\.map/u);
  }
});

test("Steam compact profile matches the refined controller-first information hierarchy", () => {
  assert.match(compactProfileSource, /data-achievement-companion-steam-compact-profile/u);
  assert.match(compactProfileSource, /width: "100%"/u);
  assert.match(compactProfileSource, /padding: "0 16px 4px"/u);
  assert.doesNotMatch(compactProfileSource, /width: 352/u);
  assert.match(indexSource, /titleView:[\s\S]*>Achievement Companion<\/span>/u);
  assert.doesNotMatch(indexSource, /AC_(?:decky_compact|main)_logo\.png/u);

  assert.doesNotMatch(compactProfileSource, /<SectionHeader title="Profile"/u);
  assert.match(compactProfileSource, /providerName="Steam"/u);
  assert.doesNotMatch(compactProfileSource, />Open Profile Full-Screen</u);
  assert.ok(compactProfileSource.includes('title={showStats ? t("qamStatsSteamHunters") : "SteamHunters Profile"}'));
  assert.ok(compactProfileSource.includes('label={showStats ? t("points") : "Points"}'));
  assert.ok(compactProfileSource.includes('label={showStats ? t("qamStatsPointsRank") : "Points Rank"}'));
  assert.match(compactProfileSource, /label=\{showStats \? t\("qamStatsLegendary"\) : "Legendary Unlocks"\}\s+tone="gold"/u);
  assert.ok(compactProfileSource.includes('label={showStats ? t("qamHomeCompletedGames") : "Completed Games"}'));
  assert.match(compactProfileSource, /title=\{showStats \? t\("qamHomeRecentUnlocks"\) : "Recent Activity"\}/u);
  assert.match(compactProfileSource, /<DeckyQamHomeSection title=\{t\("qamHomeContinue"\)\}>[\s\S]*<DeckyQamStatsGameRow/u);
  assert.match(compactProfileSource, /<SectionHeader title="Recently Played"/u);
  assert.doesNotMatch(compactProfileSource, />Steam Settings</u);

  assert.match(compactProfileSource, /export function DeckySteamCompactAction/u);
  const compactActionStart = compactProfileSource.indexOf("export function DeckySteamCompactAction");
  const compactActionEnd = compactProfileSource.indexOf("function getIconStyle", compactActionStart);
  const compactActionSource = compactProfileSource.slice(compactActionStart, compactActionEnd);
  assert.ok(compactActionStart >= 0);
  assert.ok(compactActionEnd > compactActionStart);
  assert.ok(compactActionSource.includes("<Focusable"));
  assert.ok(compactActionSource.includes("onActivate={activate}"));
  assert.ok(compactActionSource.includes("onCancel={onCancel}"));
  assert.match(compactActionSource, /role="button"/u);
  assert.match(compactActionSource, /tabIndex=\{0\}/u);
  assert.match(compactActionSource, /onGamepadFocus=/u);
  assert.doesNotMatch(compactActionSource, /isNavigable/u);
  assert.match(compactProfileSource, /target\.scrollIntoView/u);
  assert.match(compactProfileSource, /scrollCompactViewToTop/u);
  assert.doesNotMatch(compactProfileSource, /getWideViewAllActionStyle/u);
  assert.doesNotMatch(compactProfileSource, /createElement\("audio"\)|\.focus\(\)|\/sounds\//u);
  assert.doesNotMatch(compactProfileSource, /hasEnteredActionNavigation/u);
  assert.match(compactProfileSource, /useQuickAccessVisible\(\)/u);
  assert.match(compactProfileSource, /subscribeToDeckySteamCompactFocusRestore/u);
  assert.match(compactProfileSource, /handledRestorationRequest\.current === restorationRequest/u);
  assert.match(compactProfileSource, /focusTargetsRef = useRef\(new Map<string, HTMLDivElement>\(\)\)/u);
  assert.match(compactProfileSource, /focusTargetsRef\.current\.get\(latestRestorationKey\)/u);
  assert.match(raCompactProfileSource, /focusTargetsRef\.current\.get\(latestRestorationKey\)/u);
  assert.match(compactProfileSource, /const currentRestorationTarget = readDeckySteamCompactFocusTarget\(\);/u);
  assert.doesNotMatch(compactProfileSource, /useRef\(readDeckySteamCompactFocusTarget\(\)\)\.current/u);
  assert.doesNotMatch(
    raCompactProfileSource,
    /<CompactAction label="Open Profile Full-Screen" primary preferredFocus/u,
  );
  assert.match(compactProfileSource, /!isQuickAccessVisible[\s\S]*handledRestorationRequest\.current === restorationRequest/u);
  assert.match(compactProfileSource, /previousNode !== node && isQuickAccessVisible && key === restorationKey/u);
  assert.match(compactProfileSource, /requestDeckySteamGamepadFocusAfterMount\(node, 12\)/u);
  assert.match(compactProfileSource, /requestDeckySteamGamepadFocusAfterMount\(target, 12\)/u);
  assert.match(compactProfileSource, /DeckyGameArtwork compact[\s\S]*steamAppId: game\.appid[\s\S]*size=\{34\}[\s\S]*title=\{game\.title\}/u);
  assert.ok(compactProfileSource.includes('showSteamHuntersProfile ? "Steam and SteamHunters" : "Steam"'));
  assert.match(compactProfileSource, /visibleAchievements\.map/u);
  assert.match(compactProfileSource, /visibleGames\.map/u);
  const steamHuntersSection = compactProfileSource.indexOf('<SectionHeader title={showStats ? t("qamStatsSteamHunters") : "SteamHunters Profile"} home={showStats}');
  const activityCalendar = compactProfileSource.indexOf("<CompactActivityCalendar", steamHuntersSection);
  const recentActivityHeader = compactProfileSource.indexOf(': "Recent Activity"} home={showStats}');
  const recentActivityRows = compactProfileSource.indexOf('visibleAchievements.map', recentActivityHeader);
  const recentActivityViewAll = compactProfileSource.indexOf('<ViewAllAction', recentActivityRows);
  const recentlyPlayedHeader = compactProfileSource.indexOf('<SectionHeader title="Recently Played"');
  const recentlyPlayedRows = compactProfileSource.indexOf('visibleGames.map', recentlyPlayedHeader);
  const recentlyPlayedViewAll = compactProfileSource.indexOf('<ViewAllAction', recentlyPlayedRows);
  assert.ok(steamHuntersSection >= 0 && steamHuntersSection < activityCalendar);
  assert.ok(activityCalendar < recentActivityHeader);
  assert.ok(recentActivityHeader >= 0 && recentActivityHeader < recentActivityRows);
  assert.ok(recentActivityRows < recentActivityViewAll && recentActivityViewAll < recentlyPlayedHeader);
  assert.ok(recentlyPlayedHeader < recentlyPlayedRows && recentlyPlayedRows < recentlyPlayedViewAll);

});

test("native Steam retains its passive Points focus stop and Recently Played recency", () => {
  const metricStart = compactProfileSource.indexOf("function SteamProfileMetric(");
  const metricEnd = compactProfileSource.indexOf("function getListStyle", metricStart);
  const metricSource = compactProfileSource.slice(metricStart, metricEnd);
  assert.ok(metricStart >= 0 && metricEnd > metricStart);
  assert.match(metricSource, /if \(targetProps === undefined\) return <div/u);
  assert.match(metricSource, /<Focusable[\s\S]*noFocusRing[\s\S]*role="group"/u);
  assert.match(metricSource, /scrollIntoView\(\{ block: "center", inline: "nearest" \}\)/u);
  assert.match(metricSource, /getQamPassiveCardFocusStyle\(focused\)/u);
  assert.match(compactProfileSource, /label=\{showStats \? t\("points"\) : "Points"\}[\s\S]*showStats \? \{ homeDensity: true \} : \{ targetProps: targetProps\(\{ kind: "steamhunters-points" \}\) \}/u);
  assert.match(compactProfileSource, /const lastPlayed = formatRelativeTime\(game\.lastPlayedAt\)/u);
  assert.match(compactProfileSource, /getLastPlayedStyle\(\)\}>\{lastPlayed\}/u);
  assert.match(compactProfileSource, /getPlaytimeStyle\(\)\}>\{playtime\}/u);
  assert.doesNotMatch(compactProfileSource, /\$\{playtime\} today/u);
});

test("Steam compact Activity calendar overrides configured list limits until its date is cleared", () => {
  assert.match(compactProfileSource, /STEAM_COMPACT_ACTIVITY_CALENDAR_WEEKS/u);
  assert.match(compactProfileSource, /buildSteamActivityStats\(activityEntries\)/u);
  assert.match(compactProfileSource, /filterSteamActivityEntriesForDay\(activityEntries, selectedActivityDay\)/u);
  assert.match(compactProfileSource, /buildSteamCompactActivityGamesForDay\(visibleAchievements, activityKnownGames\)/u);
  assert.match(compactProfileSource, /selectedActivityDay === day \? undefined : day/u);
  assert.match(compactProfileSource, /setDeckySteamCompactActivityDay\(nextDay\)/u);
  assert.match(compactProfileSource, /data-steam-compact-activity-calendar-day="true"/u);
  assert.match(compactProfileSource, /data-steam-compact-activity-calendar-active=\{active \? "true" : "false"\}/u);
  assert.ok(compactProfileSource.includes('aria-label={`${title}, ${status}. ${active ? exitLabel : enterLabel}.`}'));
  assert.match(compactProfileSource, /const enterCalendar[\s\S]*setActive\(true\)/u);
  assert.match(compactProfileSource, /const exitCalendar[\s\S]*setActive\(false\)/u);
  assert.match(compactProfileSource, /onCancel=\{exitCalendar\}/u);
  assert.match(compactProfileSource, /gridTemplateColumns: `18px repeat\(\$\{weeks\}, minmax\(0, 1fr\)\)`/u);
  assert.match(compactProfileSource, /<DeckyCompactCalendarSection/u);
  assert.match(compactProfileSource, /<DeckyQamStatsGameRow/u);
  assert.match(compactProfileSource, /onGamepadDirection=\{handleCompactCalendarDirection\}/u);
  assert.match(compactProfileSource, /data-steam-compact-profile-action/u);
  assert.match(compactProfileSource, /data-steam-compact-recent-activity-count=\{visibleAchievements\.length\}/u);
  assert.match(compactProfileSource, /data-steam-compact-recently-played-count=\{visibleGames\.length\}/u);
  assert.match(dashboardSource, /activityEntries=\{steamActivityEntries \?\? recentAchievements\}/u);
  assert.match(bootstrapSource, /loadDeckyAchievementHistoryStateForProviderEntry\(providerId\)/u);
});

test("provider and Steam use explicit native entry scopes without changing RetroAchievements", () => {
  const providerLauncherStart = bootstrapSource.indexOf("function ProviderLauncherCard");
  const providerLauncherEnd = bootstrapSource.indexOf("function formatSteamLibraryScanUpdatedLabel", providerLauncherStart);
  const providerLauncherSource = bootstrapSource.slice(providerLauncherStart, providerLauncherEnd);
  const steamActionStart = compactProfileSource.indexOf("export function DeckySteamCompactAction");
  const steamActionEnd = compactProfileSource.indexOf("function getIconStyle", steamActionStart);
  const steamActionSource = compactProfileSource.slice(steamActionStart, steamActionEnd);
  const retroProfileEntryStart = dashboardSource.indexOf("function OverviewProfileEntry");
  const retroProfileEntryEnd = dashboardSource.indexOf("function ProviderIdentityRow", retroProfileEntryStart);
  const retroProfileEntrySource = dashboardSource.slice(retroProfileEntryStart, retroProfileEntryEnd);

  assert.ok(providerLauncherStart >= 0 && providerLauncherEnd > providerLauncherStart);
  assert.ok(steamActionStart >= 0 && steamActionEnd > steamActionStart);
  assert.ok(retroProfileEntryStart >= 0 && retroProfileEntryEnd > retroProfileEntryStart);

  assert.match(bootstrapSource, /NavEntryPositionPreferences/u);
  assert.match(compactProfileSource, /NavEntryPositionPreferences/u);
  assert.match(
    bootstrapSource,
    /providerListHasReceivedFocus[\s\S]*navEntryPreferPosition: NavEntryPositionPreferences\.PREFERRED_CHILD[\s\S]*preferredFocus/u,
  );
  assert.match(bootstrapSource, /onFocused=\{\(\) => setProviderListHasReceivedFocus\(true\)\}/u);
  assert.match(
    providerLauncherSource,
    /preferredFocus=\{preferredFocus\}/u,
    "provider cards preserve their controller focusability while accepting the entry target marker",
  );
  assert.match(bootstrapSource, /preferredFocus=\{index === 0\}/u);
  assert.match(bootstrapSource, /preferredFocus=\{visibleProviders\.length === 0\}/u);
  assert.match(bootstrapSource, /index === 0 \? \{ elementRef: setProviderInitialFocusTarget \} : \{\}/u);
  assert.match(
    bootstrapSource,
    /label=\{t\("qamAddProvider"\)\}[\s\S]*if \(noConfiguredProviders && element\) setProviderInitialFocusTarget\(element\)/u,
  );

  assert.match(
    compactProfileSource,
    /<Focusable[\s\S]*navEntryPreferPosition=\{NavEntryPositionPreferences\.PREFERRED_CHILD\}[\s\S]*preferredFocus/u,
  );
  assert.match(steamActionSource, /preferredFocus=\{preferredFocus\}/u);
  assert.match(
    compactProfileSource,
    /<DeckyCompactProfileHeader[\s\S]*onActivate=\{\(\) => openStats\("profile"\)\}[\s\S]*targetProps=\{targetProps\(\{ kind: "profile" \}\)\}/u,
  );
  assert.match(compactProfileSource, /preferredFocus: key === restorationKey/u);

  assert.doesNotMatch(retroProfileEntrySource, /navEntryPreferPosition|preferredFocus/u);

  assert.match(providerLauncherSource, /<DeckyQamProviderMenuRow[\s\S]*onSelect=\{onClick\}/u);
  const providerMenuRow = readFileSync("src/platform/decky/decky-qam-provider-menu-row.tsx", "utf8");
  assert.match(providerMenuRow, /<Focusable[\s\S]*onActivate=\{onSelect\}/u);
  assert.match(steamActionSource, /onCancel=\{onCancel\}/u);
});

test("Steam compact settings reuse the provider configuration and keep API credentials in provider setup", () => {
  assert.match(dashboardSource, /DeckySteamCompactSettings/u);
  assert.match(dashboardSource, /isShowingSteamCompactSettings/u);
  assert.doesNotMatch(dashboardSource, /onOpenSettings=\{onOpenSteamCompactSettings\}/u);
  assert.match(dashboardSource, /onOpenApiSettings=\{onOpenSettings\}/u);
  assert.doesNotMatch(bootstrapSource, /includePlayedFreeGames/u);
  assert.match(compactSettingsSource, /data-achievement-companion-steam-compact-settings/u);
  assert.match(compactSettingsSource, /padding: "0 16px 4px"/u);
  assert.match(compactSettingsSource, /data-achievement-companion-steam-settings-initial-focus/u);
  assert.match(compactSettingsSource, /autoFocus=\{isInitialFocusTarget\}/u);
  assert.match(compactSettingsSource, /preferredFocus=\{isInitialFocusTarget\}/u);
  assert.doesNotMatch(compactSettingsSource, /takeDeckySteamGamepadFocus|\.focus\(\)|requestAnimationFrame|scrollTop = 0/u);
  assert.match(compactSettingsSource, /writeValidatedDeckySteamProviderConfig/u);
  assert.doesNotMatch(compactSettingsSource, /apiKeyDraft/u, "settings must not contain a second API-key field");
  assert.match(compactSettingsSource, /Recent Activity/u);
  assert.doesNotMatch(compactSettingsSource, /Recently Played/u);
  assert.match(compactSettingsSource, /label="Activity Calendar"/u);
  assert.match(compactSettingsSource, /options=\{ACTIVITY_CALENDAR_WEEK_OPTIONS\}/u);
  assert.match(compactSettingsSource, /steamCompactActivityCalendarWeeks/u);
  assert.doesNotMatch(compactSettingsSource, /Show free games/u);
  assert.match(compactSettingsSource, /API Settings/u);
  assert.match(compactSettingsSource, /getCompactSettingLabelStyle/u);
  assert.match(compactSettingsSource, /getCompactSettingDescriptionStyle/u);
  assert.doesNotMatch(compactSettingsSource, /getToggleFieldWrapperStyle/u);
  assert.match(compactSettingsSource, /const persistSettings = \(\): void =>/u);
  assert.match(compactSettingsSource, /saveQueueRef\.current = saveQueueRef\.current\.then/u);
  assert.match(compactSettingsSource, /onChange=\{updateRecentAchievementsCount\}/u);
  assert.match(compactSettingsSource, /onChange=\{updateActivityCalendarWeeks\}/u);
  assert.doesNotMatch(compactSettingsSource, /Save Settings|Back to Steam Profile|Saving\.\.\./u);
  assert.match(bootstrapSource, /recentlyPlayedGames: qamHome \? data\.recentlyPlayedGames : data\.recentlyPlayedGames\.slice\(0, dashboardPreferences\.recentlyPlayedCount\)/u);
  assert.match(bootstrapSource, /recentAchievements: deferRecentLimit \? data\.recentAchievements : data\.recentAchievements\.slice\(0, dashboardPreferences\.recentAchievementsCount\)/u);
  assert.match(bootstrapSource, /const dashboardSettingsSignature = providerId;/u);
  assert.doesNotMatch(bootstrapSource, /dashboardSettingsSignature = `[^`]*recentlyPlayedCount/u);
  assert.match(compactSettingsSource, /function SteamCompactCountPicker/u);
  assert.match(compactSettingsSource, /showContextMenu/u);
  assert.match(compactSettingsSource, /requestDeckySteamGamepadFocusAfterMount\(triggerRef\.current\)/u);
  assert.match(compactSettingsSource, /<Menu label=\{label\} onCancel=\{closeMenu\}>/u);
  assert.match(compactSettingsSource, /<MenuItem/u);
  assert.match(compactSettingsSource, /\{ bModal: true, bMatchWidth: true \}/u);
  assert.doesNotMatch(compactSettingsSource, /data-achievement-companion-count-picker-option/u);
  assert.doesNotMatch(compactSettingsSource, /DropdownItem/u);
});

test("Steam compact profile loads optional SteamHunters data and routes History within Quick Access", () => {
  const steamDashboardStart = dashboardSource.indexOf("profile.providerId === STEAM_PROVIDER_ID");
  const compactProfileUsage = dashboardSource.indexOf("<DeckySteamCompactProfile", steamDashboardStart);
  assert.ok(steamDashboardStart >= 0);
  assert.ok(compactProfileUsage > steamDashboardStart);
  assert.ok(dashboardSource.includes("steamHuntersProfile={steamHuntersProfile}"));
  assert.match(dashboardSource, /onOpenAchievementHistory\(profile\.providerId\)/u);
  assert.match(dashboardSource, /onOpenCompletionProgress\(profile\.providerId\)/u);

  assert.match(bootstrapSource, /loadDeckySteamHuntersProfileStateForProviderEntry\(STEAM_PROVIDER_ID\)/u);
  assert.match(bootstrapSource, /useDeckyCompactNavigation\(\)/u);
  assert.match(bootstrapSource, /setDeckyCompactNavigation\(\{ kind: "provider-dashboard", providerId/u);
  assert.doesNotMatch(bootstrapSource, /preserveCompactSelectionForFullscreen|preserveCompactSelectionAfterFullscreen/u);
  assert.match(compactNavigationSource, /useSyncExternalStore/u);
  assert.match(compactNavigationSource, /kind: "provider-dashboard"/u);
  assert.match(bootstrapSource, /setDeckyCompactNavigation\(\{ kind: "achievement-history", providerId \}\)/u);
  assert.match(bootstrapSource, /setDeckyCompactNavigation\(\{ kind: "all-games", providerId \}\)/u);
});

test("Steam compact entry keeps cached custom Home visible and retains the native theme's loading behavior", () => {
  assert.match(bootstrapSource, /initialProviderRefresh = useRef<boolean \| undefined>\(undefined\)/u);
  assert.match(bootstrapSource, /claimDeckyCompactSteamDashboardRefresh\(\)/u);
  assert.match(bootstrapSource, /dashboardForceRefreshNextLoad = useRef\(initialProviderRefresh\.current\)/u);
  assert.match(bootstrapSource, /if \(forceRefresh\) \{\s*startDeckyProviderProfileDataSession\(providerId\)/u);
  assert.match(bootstrapSource, /const steamHuntersProfileLoader = useMemo[\s\S]*loadDeckySteamHuntersProfileStateForProviderEntry\(STEAM_PROVIDER_ID\)/u);
  assert.match(bootstrapSource, /const isSteamCompactProfileLoading =/u);
  const steamLoadingGate = bootstrapSource.slice(
    bootstrapSource.indexOf("const isSteamCompactProfileLoading ="),
    bootstrapSource.indexOf("const isRetroAchievementsCompactProfileLoading ="),
  );
  assert.match(steamLoadingGate, /steamHuntersPersonalDataEnabled && steamId !== undefined/u);
  assert.match(steamLoadingGate, /steamHuntersProfileState\.status === "loading"/u);
  assert.match(
    bootstrapSource,
    /isRenderableDashboardState\(visibleState\) && \(!isCompactProfileLoading \|\| qamHome\)[\s\S]*<DeckyDashboardView/u,
  );
  assert.match(bootstrapSource, /state\.error !== undefined \|\| accountIssue !== undefined[\s\S]*<DeckyQamFailureState[^>]*cached/u);
  assert.match(bootstrapSource, /<DeckyCompactLoadingState[\s\S]*Loading Steam profile\.\.\./u);
  assert.match(bootstrapSource, /Fetching the latest Steam profile and SteamHunters data\./u);
  assert.match(
    bootstrapSource,
    /<TopAlignedScrollViewport[\s\S]*restoreAfterLayout=\{selectedProviderId === STEAM_PROVIDER_ID \|\| selectedProviderId === "retroachievements"\}[\s\S]*scrollKey="dashboard"/u,
  );

  assert.match(compactLoadingSource, /data-achievement-companion-compact-loading-state/u);
  assert.match(compactLoadingSource, /justifyContent: "center"/u);
  assert.match(compactLoadingSource, /flex: "1 1 auto"/u);
  assert.match(compactLoadingSource, /findDeckyScrollContainerAncestor\(surface\)/u);
  assert.match(compactLoadingSource, /scrollContainer\.style\.overflowY = "hidden"/u);
  assert.match(compactLoadingSource, /scrollContainer\.style\.overflowY = previousOverflowY/u);
  assert.match(compactLoadingSource, /touchAction: "none"/u);
  assert.match(compactLoadingSource, /scrollContainer\.getBoundingClientRect\(\)\.bottom - surface\.getBoundingClientRect\(\)\.top/u);
  assert.match(compactLoadingSource, /ownerWindow\.requestAnimationFrame\(updateVisibleHeight\)/u);
  assert.match(compactLoadingSource, /ownerWindow\.cancelAnimationFrame\(updateFrame\)/u);
  assert.match(compactLoadingSource, /isError \? onCancel \?\? consumeCompactLoadingBack : consumeCompactLoadingBack/u);
  assert.match(compactLoadingSource, /registerCompactProviderCancelCallback\([\s\S]*surfaceRef\.current,[\s\S]*isError \? onCancel/u);
  assert.match(compactLoadingSource, /padding: "18px 16px"/u);
  assert.match(compactLoadingSource, /DeckyLoadingBrandMark compact isLoading=\{!isError\}/u);
  assert.match(compactLoadingSource, /aria-busy=\{!isError\}/u);
  assert.doesNotMatch(compactLoadingSource, /actions|DeckyCompactPillAction/u);
  assert.match(bootstrapSource, /Loading Steam profile\.\.\.[\s\S]*onCancel=\{onBackToProviders\}|onCancel=\{onBackToProviders\}[\s\S]*Loading Steam profile\.\.\./u);
  assert.match(bootstrapSource, /<DeckyQamResourceScreen[^>]*loading="qamStateLoadingGame"[\s\S]*onBack=\{onBackToDashboard\}/u);
});

test("Steam compact profile uses a validated Steam scan or omits the personal metrics section", () => {
  assert.match(compactProfileSource, /settings\.steamHuntersPersonalDataEnabled\s*&& hasMeaningfulSteamHuntersProfile\(steamHuntersProfile\)/u);
  assert.match(compactProfileSource, /steamLibraryAchievementScanSummary\.scannedGameCount > 0/u);
  assert.match(compactProfileSource, /showSteamHuntersProfile \? <section[\s\S]*showSteamLibraryFallback \? <section/u);
  assert.ok(compactProfileSource.includes('<SectionHeader title={showStats ? t("qamStatsLibraryScan") : "Steam Library Scan"}'));
  assert.match(compactProfileSource, /showSteamLibraryFallback \? "steam-profile-metric" : "profile"/u);
  assert.match(dashboardSource, /steamLibraryAchievementScanSummary !== undefined \? \{ steamLibraryAchievementScanSummary \} : \{\}/u);
});
