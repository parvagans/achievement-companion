import { findDeckyScrollContainerAncestor } from "./decky-scroll-viewport";
import { moveLibraryFocus } from "./decky-library-focus";
import { nativeSteamText as t, readNativeSteamLocale } from "./native-localization";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { createUpNextPinAction } from "./decky-up-next-pin-action";
import { DeckyUpNextPinIcon } from "./decky-up-next-pin-icon";
import { useDeckyUpNextSnapshot } from "./decky-up-next-snapshot";
import { DialogButton, Focusable, GamepadButton, type GamepadEvent } from "@decky/ui";
import { memo, useLayoutEffect, useMemo, useRef, useState, type JSX } from "react";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import { useDeckyGameOverviewPreferences } from "./decky-game-overview-preferences";
import { isGameOverviewGoalComplete, selectGameOverviewSuggestions } from "./decky-game-overview-recommendations";
import { buildDeckyManageSuggestionsMenuItems, buildRetroAchievementsGoalSettingsMenuItem, type DeckyGameOverviewActions, type DeckyOverviewMenuItem } from "./decky-overview-menu-model";
import { DeckyOverviewMenuButton } from "./decky-overview-controls";
import { openNativeSteamAchievements, readNativeAchievementJumpReturn, restoreNativeAchievementJumpReturn } from "./decky-native-achievement-jump";
import { DeckyNativeAchievementTypeLabel, getNativeAchievementTypeLabel, getAchievementTypeBadgeDescriptor } from "./decky-achievement-type-badge";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { openDeckyNativePinnedAchievementsModal } from "./decky-pinned-achievements-modal";

export const NATIVE_UP_NEXT_TAB_ID = "AchievementCompanionUpNext";

interface NativeTab {
  readonly id: string;
  readonly title: string;
  readonly content?: JSX.Element;
}

/** Keep Steam's descriptors and order intact while adding the RA Up Next tab. */
export function withNativeUpNextTab(tabs: readonly NativeTab[], content: JSX.Element): readonly NativeTab[] {
  const activity = tabs.findIndex((tab) => tab.id === "WhatsNew");
  if (activity < 0 || !tabs.some((tab) => tab.id === "YourStuff") || tabs.some((tab) => tab.id === NATIVE_UP_NEXT_TAB_ID)) {
    return tabs;
  }
  return [
    ...tabs.slice(0, activity + 1),
    { id: NATIVE_UP_NEXT_TAB_ID, title: t("upNext"), content },
    ...tabs.slice(activity + 1),
  ];
}

const styles = `
.ac-native-up-next { box-sizing:border-box; color:#dcdedf; margin:0 auto; max-width:1160px; padding:16px 48px 28px; }
.ac-native-up-next * { box-sizing:border-box; }
.ac-native-up-next__toolbar { align-items:center; display:flex; flex-wrap:wrap; justify-content:space-between; gap:8px 16px; margin-bottom:6px; }
.ac-native-up-next__toolbar-actions { align-items:center; display:flex; flex-wrap:wrap; gap:8px; }
.ac-native-up-next h2 { font-size:26px; font-weight:700; margin:0; }
.ac-native-up-next__meta { color:#a9b1ba; font-size:15px; margin-bottom:9px; }
.ac-native-up-next__bar { background:rgba(255,255,255,.14); border-radius:3px; height:5px; margin-bottom:18px; overflow:hidden; }
.ac-native-up-next__bar-fill { background:#66c0f4; height:100%; }
.ac-native-up-next__heading { color:#9fb1c0; font-size:15px; font-weight:700; letter-spacing:.07em; margin:0 0 12px; text-transform:uppercase; }
.ac-native-up-next__rail { position:relative; padding-inline:22px; }
.ac-native-up-next__arrow {
  position:absolute; top:50%; transform:translateY(-50%); display:flex; align-items:center;
  color:#e0efff; pointer-events:none; filter:drop-shadow(0 1px 2px #0009);
}
.ac-native-up-next__arrow[data-direction="left"] { left:-4px; transform:translateY(-50%) rotate(180deg); }
.ac-native-up-next__arrow[data-direction="right"] { right:-4px; }
.ac-native-up-next__grid.Panel {
  display:flex; gap:12px; overflow-x:auto; overflow-y:hidden; scrollbar-width:none;
  padding:3px 0; width:100%; min-width:0; scroll-behavior:auto;
}
.ac-native-up-next { container-type:inline-size; }
.ac-native-up-next__counter { display:inline-flex; gap:6px; align-items:center; font-variant-numeric:tabular-nums; color:#d5e5fc; font-weight:600; }
.ac-native-up-next__grid .ac-native-up-next__item.Panel {
  flex:0 0 calc((100% - 24px) / 3); flex-direction:column; gap:10px;
  min-height:170px; padding:14px; text-align:left;
}
.ac-native-up-next__grid .ac-native-up-next__item.Panel.gpfocus {
  outline:2px solid #bee1ff; outline-offset:-2px; background:#344c69; color:white;
}
.ac-native-up-next__grid .ac-native-up-next__copy { width:100%; }
.ac-native-up-next__grid .ac-native-up-next__title-row { flex-wrap:wrap; }
.ac-native-up-next__grid .ac-native-up-next__name { flex-basis:70%; }
.ac-native-up-next__grid .ac-native-up-next__description { -webkit-line-clamp:3; color:#d3dce6; }
.ac-native-up-next__toolbar-actions.Panel { margin-top:14px; }
.ac-native-up-next__toolbar-actions .ac-native-up-next__browse.Panel { margin-top:0; margin-left:auto; }
[data-ac-library-layout="expanded"] .ac-native-up-next { max-width:1240px; }
[data-ac-library-layout="expanded"] .ac-native-up-next .ac-native-up-next__item.Panel {
  min-height:clamp(210px,32vh,308px); gap:16px; padding:20px;
}
[data-ac-library-layout="expanded"] .ac-native-up-next__badge { width:88px; height:88px; flex-basis:88px; }
[data-ac-library-layout="expanded"] .ac-native-up-next__name { font-size:19px; }
[data-ac-library-layout="expanded"] .ac-native-up-next__description { font-size:16px; -webkit-line-clamp:5; }
@container (max-width:680px) {
  .ac-native-up-next__grid .ac-native-up-next__item.Panel { flex-basis:calc((100% - 12px) / 2); }
}
@container (max-width:440px) {
  .ac-native-up-next__grid .ac-native-up-next__item.Panel { flex-basis:100%; }
}
.ac-native-up-next__item.Panel { align-items:flex-start; background:rgba(172,178,201,.1); border:1px solid rgba(255,255,255,.12); border-radius:5px; color:#dcdedf; display:flex; gap:12px; min-height:116px; min-width:0; padding:14px; transform:none !important; }
.ac-native-up-next__item.Panel.gpfocus { background:rgba(172,178,201,.23); border-color:#dcdedf; box-shadow:inset 0 0 0 1px #dcdedf; }
.ac-native-up-next__badge { background:#232932; border-radius:0; flex:0 0 64px; height:64px; object-fit:contain; width:64px; }
.ac-native-up-next__copy { flex:1 1 auto; min-width:0; }
.ac-native-up-next__title-row { align-items:flex-start; display:flex; gap:8px; justify-content:space-between; min-width:0; }
.ac-native-up-next__name { display:-webkit-box; flex:1 1 auto; font-size:16px; font-weight:600; line-height:1.25; min-width:0; overflow:hidden; -webkit-box-orient:vertical; -webkit-line-clamp:2; }
.ac-native-up-next__classification { flex:0 0 auto; pointer-events:none; }
.ac-native-up-next__description { color:#a9b1ba; display:-webkit-box; font-size:14px; line-height:1.3; margin-top:5px; overflow:hidden; -webkit-box-orient:vertical; -webkit-line-clamp:2; }
.ac-native-up-next__empty { background:rgba(172,178,201,.08); border-radius:5px; color:#a9b1ba; font-size:16px; padding:22px; }
.ac-native-up-next__browse.Panel { background:rgba(172,178,201,.1); border:1px solid rgba(255,255,255,.12); border-radius:4px; color:#dcdedf; display:inline-flex; font-size:15px; margin-top:18px; padding:10px 16px; transform:none !important; }
.ac-native-up-next__browse.Panel.gpfocus { background:rgba(172,178,201,.23); border-color:#dcdedf; box-shadow:inset 0 0 0 1px #dcdedf; }
@media (max-width:900px) { .ac-native-up-next { padding:16px 28px; } .ac-native-up-next__item.Panel { min-height:82px; } }
`;

export function DeckyNativeUpNext({ projection, resolvePinAppId }: {
  readonly projection: NativeRetroAchievementsProjection;
  readonly resolvePinAppId?: (gameId: string) => number | undefined;
}): JSX.Element {
  const rootRef = useRef<HTMLDivElement>(null);
  const suggestionRefs = useRef(new Map<string, HTMLDivElement>());
  const suggestionsMenuRef = useRef<HTMLDivElement | null>(null);
  const pinsButtonRef = useRef<HTMLDivElement>(null);
  const browseRef = useRef<HTMLDivElement | null>(null);
  const pendingSkipFocusRef = useRef<string | null | undefined>();
  const lastFocusedSuggestionIdRef = useRef<string | null>(null);
  const [focusedSuggestionId, setFocusedSuggestionId] = useState<string | null>(null);
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (root === null) return;
    let ancestor = root.parentElement;
    while (ancestor !== null) {
      const overflow = root.ownerDocument.defaultView?.getComputedStyle(ancestor).overflowY;
      if ((overflow === "auto" || overflow === "scroll") && ancestor.scrollWidth > ancestor.clientWidth) {
        const scroller = ancestor;
        const keepHorizontalOrigin = (): void => {
          if (scroller.scrollLeft !== 0) scroller.scrollLeft = 0;
        };
        keepHorizontalOrigin();
        scroller.addEventListener("scroll", keepHorizontalOrigin, { passive: true });
        return () => { scroller.removeEventListener("scroll", keepHorizontalOrigin); };
      }
      ancestor = ancestor.parentElement;
    }
  }, []);
  const preferences = useDeckyGameOverviewPreferences("retroachievements", projection.raGameId);
  const snapshot = useDeckyUpNextSnapshot(projection.detailSnapshot);
  const completed = useMemo(() => snapshot !== undefined
    && isGameOverviewGoalComplete(snapshot, preferences.retroAchievementsGoal, projection.mode),
  [snapshot, preferences.retroAchievementsGoal, projection.mode]);
  const ranked = useMemo(() => snapshot === undefined ? [] : selectGameOverviewSuggestions({
    snapshot,
    goal: preferences.retroAchievementsGoal,
    achievementMode: projection.mode,
    hiddenAchievementIds: preferences.hiddenAchievementIds,
    browseAll: true, pinnedAchievements: preferences.pinnedAchievements,
  }), [snapshot, preferences.retroAchievementsGoal, preferences.hiddenAchievementIds, preferences.pinnedAchievements, projection.mode]);
  // Keep the focused card in place while the player pins several in a row.
  const orderKey = [projection.raGameId, projection.mode, preferences.retroAchievementsGoal].join(":");
  const order = useRef<{ key: string; ids: string[] }>();
  const suggestions = useMemo(() => {
    if (order.current?.key !== orderKey) return ranked;
    const positions = new Map(order.current.ids.map((id, i) => [id, i]));
    const index = (id: string) => positions.get(id) ?? Infinity;
    return [...ranked].sort((a,b) => index(a.achievement.achievementId) - index(b.achievement.achievementId));
  }, [ranked, orderKey]);
  useLayoutEffect(() => {
    order.current = { key: orderKey, ids: suggestions.map(s => s.achievement.achievementId) };
  }, [suggestions, orderKey]);
  const hiddenAchievements = useMemo(() => {
    const hiddenIds = new Set(preferences.hiddenAchievementIds);
    return snapshot?.achievements.filter((achievement) => !achievement.isUnlocked && hiddenIds.has(achievement.achievementId)) ?? [];
  }, [snapshot, preferences.hiddenAchievementIds]);
  useLayoutEffect(() => {
    const pendingId = pendingSkipFocusRef.current;
    if (pendingId === undefined) return;
    pendingSkipFocusRef.current = undefined;
    const target = (pendingId === null ? undefined : suggestionRefs.current.get(pendingId))
      ?? suggestionsMenuRef.current ?? browseRef.current;
    if (target?.matches(".gpfocus")) return;
    return requestDeckySteamGamepadFocusAfterMount(target);
  }, [suggestions]);
  useLayoutEffect(() => {
    const appId = Number(projection.appId);
    const id = readNativeAchievementJumpReturn(appId, "up-next");
    if (id === undefined) return;
    const target = id === "pins" ? pinsButtonRef.current : id === "browse" ? browseRef.current
      : suggestionRefs.current.get(id) ?? suggestionsMenuRef.current;
    return restoreNativeAchievementJumpReturn(target, appId, "up-next", id);
  }, [projection.appId, suggestions]);
  const percent = projection.total > 0 ? Math.round(projection.earned / projection.total * 100) : 0;
  const browse = (): void => {
    openNativeSteamAchievements({ appId: Number(projection.appId), surface: "up-next", originKey: "browse", origin: browseRef.current });
  };
  const browseAchievement = (achievementId: string): void => {
    openNativeSteamAchievements({ appId: Number(projection.appId), targetId: `ra:${achievementId}`,
      surface: "up-next", originKey: achievementId, origin: suggestionRefs.current.get(achievementId) ?? suggestionsMenuRef.current,
      document: rootRef.current?.ownerDocument });
  };
  const skipSuggestion = (achievementId: string, restoreCardFocus: boolean): void => {
    if (restoreCardFocus) {
      const index = suggestions.findIndex(({ achievement }) => achievement.achievementId === achievementId);
      pendingSkipFocusRef.current = suggestions[index + 1]?.achievement.achievementId
        ?? suggestions[index - 1]?.achievement.achievementId ?? null;
    }
    if (!preferences.hideSuggestion(achievementId)) pendingSkipFocusRef.current = undefined;
  };
  const togglePin = (id: string): void => {
    if (suggestionRefs.current.get(id)?.matches(".gpfocus")) pendingSkipFocusRef.current = id;
    preferences.togglePinnedAchievement(id, projection.mode);
  };
  // Keep callbacks current without rendering every offscreen card on each D-pad step.
  const actions = useRef({ togglePin, skipSuggestion, browseAchievement });
  useLayoutEffect(() => { actions.current = { togglePin, skipSuggestion, browseAchievement }; });
  const currentSuggestion = suggestions.find(({ achievement }) => achievement.achievementId === lastFocusedSuggestionIdRef.current)
    ?? suggestions[0];
  const selected = currentSuggestion?.achievement.achievementId;
  const selectedIndex = suggestions.findIndex(item => item.achievement.achievementId === selected);
  const selectedPin = createUpNextPinAction(currentSuggestion, projection.mode, preferences.canPin ? togglePin : undefined);
  // Steam can leave the Play bar expanded while its inner tab panel
  // considers the toolbar visible. Reveal the panel in the outer scroller.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const pane = root?.closest<HTMLElement>('[role="tabpanel"]');
    const owner = pane?.ownerDocument.defaultView;
    if (!root || !pane || !owner) return;
    let pending = 0;
    const reveal = () => {
      if (pending) return;
      pending = owner.requestAnimationFrame(() => {
        pending = 0;
        if (!root.matches(":focus-within") && !root.querySelector(".gpfocus")) return;
        const bounds = pane.getBoundingClientRect();
        if (bounds.bottom <= owner.innerHeight + 1) return;
        const outer = findDeckyScrollContainerAncestor(pane);
        if (!outer) return;
        const excess = bounds.bottom - Math.min(owner.innerHeight, outer.getBoundingClientRect().bottom);
        if (excess > 1) outer.scrollTop += Math.min(excess, Math.max(0, bounds.top));
      });
    };
    const enter = (event: FocusEvent) => {
      const previous = event.relatedTarget as Element | null;
      if (previous?.closest?.(".ac-native-up-next__grid") && (event.target as Element).closest(".ac-native-up-next__grid")) return;
      reveal();
    };
    root.addEventListener("focusin", enter);
    owner.addEventListener("resize", reveal);
    return () => {
      owner.cancelAnimationFrame(pending);
      root.removeEventListener("focusin", enter);
      owner.removeEventListener("resize", reveal);
    };
  }, []);
  const goalRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const root = rootRef.current;
    const pane = root?.closest<HTMLElement>('[role="tabpanel"]');
    const owner = pane?.ownerDocument.defaultView;
    if (!pane || !owner || !root) return;
    const tab = pane.ownerDocument.getElementById(pane.getAttribute("aria-labelledby") ?? pane.id.replace(/_Content$/, ""));
    if (!tab) return;
    const card = (i: number) => suggestionRefs.current.get(suggestions[i]?.achievement.achievementId ?? "");
    const current = () => card(Math.max(0, selectedIndex)) ?? goalRef.current;
    const move = (raw: Event) => {
      const event = raw as GamepadEvent;
      const source = event.target as HTMLElement;
      if (event.defaultPrevented || (!tab.contains(source) && !root.contains(source))
        || source.closest('[role="menu"],[role="dialog"]')) return;
      const button = event.detail?.button;
      const up = button === GamepadButton.DIR_UP;
      const down = button === GamepadButton.DIR_DOWN;
      const controls = [goalRef.current, suggestionsMenuRef.current, pinsButtonRef.current, browseRef.current];
      const control = controls.findIndex(node => node?.contains(source));
      const id = source.closest<HTMLElement>("[data-ac-native-up-next-id]")?.dataset["acNativeUpNextId"];
      const i = id ? suggestions.findIndex(item => item.achievement.achievementId === id) : -1;
      let target: HTMLElement | null | undefined;
      if (tab.contains(source)) {
        if (down || button === GamepadButton.OK) target = current();
      } else if (i >= 0) {
        if (up) target = tab;
        else if (down) target = controls[0];
        else if (button === GamepadButton.DIR_LEFT) target = card(i - 1) ?? card(i);
        else if (button === GamepadButton.DIR_RIGHT) target = card(i + 1) ?? card(i);
      } else if (control >= 0) {
        if (up || down) {
          // Localized toolbar buttons can wrap on handheld displays.
          const origin = controls[control]!.getBoundingClientRect();
          const center = origin.left + origin.width / 2;
          let distance = Infinity;
          for (const candidate of controls) {
            if (!candidate || candidate === controls[control]) continue;
            const bounds = candidate.getBoundingClientRect();
            if (up ? bounds.bottom > origin.top : bounds.top < origin.bottom) continue;
            const delta = Math.abs(bounds.left + bounds.width / 2 - center);
            if (delta < distance) { target = candidate; distance = delta; }
          }
          target ??= up ? (suggestions.length ? current() : tab) : controls[control];
        }
        if (button === GamepadButton.DIR_LEFT) target = controls[Math.max(0, control - 1)];
        if (button === GamepadButton.DIR_RIGHT) target = controls[Math.min(controls.length - 1, control + 1)];
      }
      if (!moveLibraryFocus(event, target)) return;
      if (target === tab) pane.scrollTop = 0;
      event.preventDefault();
      event.stopPropagation();
    };
    const activate = (raw: Event) => {
      if ((raw as GamepadEvent).detail?.button === GamepadButton.OK && tab.contains(raw.target as Node)) move(raw);
    };
    const parent = pane.ownerDocument;
    parent.addEventListener("vgp_ondirection", move, true);
    parent.addEventListener("vgp_onbuttondown", activate, true);
    return () => {
      parent.removeEventListener("vgp_ondirection", move, true);
      parent.removeEventListener("vgp_onbuttondown", activate, true);
    };
  }, [suggestions, selectedIndex]);
  const locale = readNativeSteamLocale();
  const goal = preferences.retroAchievementsGoal;
  const goalLabel = locale === "en" ? goal : t(goal === "beat" ? "goalBeat" : "goalMaster", undefined, locale);
  // The menu contains several actions per achievement. Materialize it only
  // when opened, and keep it stable until the suggestions or selection change.
  const suggestionMenuItems = useMemo(() => {
    let cached: readonly DeckyOverviewMenuItem[] | undefined;
    return () => {
      if (cached) return cached;
      const menuActions: DeckyGameOverviewActions = {
        suggestions,
        achievementMode: projection.mode,
        onTogglePin: (id) => preferences.togglePinnedAchievement(id, projection.mode),
        hiddenSuggestions: hiddenAchievements,
        onOpenAchievement: browseAchievement,
        onJumpToAchievement: browseAchievement,
        onDismissSuggestion: (achievementId) => skipSuggestion(achievementId, false),
        onRestoreSuggestion: preferences.restoreSuggestion,
        onRestoreAllSuggestions: preferences.restoreAllSuggestions,
        onFocusedSuggestionChange: () => undefined,
      };
      const manageItems = buildDeckyManageSuggestionsMenuItems(menuActions, "achievements", locale);
      cached = [
        { key: "manage", label: t("manageSuggestions", { count: hiddenAchievements.length }), items: manageItems.length > 0 ? manageItems : [{ key: "none", label: t("noSuggestionsToManage") }] },
        { key: "restore-all", label: t("restoreSuggestions"), tone: "positive", onSelect: preferences.restoreAllSuggestions },
        ...(currentSuggestion === undefined ? [] : [{ key: "skip", label: t("skipSuggestion"), tone: "destructive" as const, onSelect: () => skipSuggestion(currentSuggestion.achievement.achievementId, false) }]),
      ];
      return cached;
    };
  }, [suggestions, hiddenAchievements, currentSuggestion, projection.mode, locale, preferences.canPin]);
  const goalMenu = buildRetroAchievementsGoalSettingsMenuItem({
    globalGoal: preferences.globalRetroAchievementsGoal,
    ...(preferences.retroAchievementsGoalOverride !== undefined ? { gameGoalOverride: preferences.retroAchievementsGoalOverride } : {}),
    onSetGlobalGoal: preferences.setGlobalRetroAchievementsGoal,
    onSetGameGoalOverride: preferences.setRetroAchievementsGameGoal,
  }, locale);

  return <div ref={rootRef} className="ac-native-up-next" data-achievement-companion-native-up-next="true">
    <style>{styles}</style>
    <div className="ac-native-up-next__toolbar"><h2>{t("upNext")}</h2>{suggestions.length > 0 && <span className="ac-native-up-next__counter">
      {`${selectedIndex + 1} / ${suggestions.length}`}
    </span>}</div>
    <div className="ac-native-up-next__meta">{projection.title} · {t("achievementProgress", { earned: projection.earned, total: projection.total })} · {percent}%</div>
    <div className="ac-native-up-next__bar"><div className="ac-native-up-next__bar-fill" style={{ width: `${percent}%` }} /></div>
    <div className="ac-native-up-next__heading">{t(completed ? "goalComplete" : "upNextGoal", { goal: goalLabel })}</div>
    {suggestions.length > 0 ? <div className="ac-native-up-next__rail">
      {selectedIndex > 0 && <span className="ac-native-up-next__arrow" data-direction="left" aria-hidden="true">
        <DeckyQamDesignIcon name="chevron-right" />
      </span>}
      <Focusable className="ac-native-up-next__grid" flow-children="left-right" noFocusRing tabIndex={-1}>
        {suggestions.map(suggestion => <SuggestionCard key={suggestion.achievement.achievementId}
          suggestion={suggestion} mode={projection.mode} canPin={preferences.canPin}
          selected={selected === suggestion.achievement.achievementId} focused={focusedSuggestionId === suggestion.achievement.achievementId}
          actions={actions} suggestionRefs={suggestionRefs} lastFocusedSuggestionIdRef={lastFocusedSuggestionIdRef}
          setFocusedSuggestionId={setFocusedSuggestionId} locale={locale} />)}
      </Focusable>
      {selectedIndex + 1 < suggestions.length && <span className="ac-native-up-next__arrow" data-direction="right" aria-hidden="true">
        <DeckyQamDesignIcon name="chevron-right" />
      </span>}
    </div> : <div className="ac-native-up-next__empty">{completed ? t("goalCompleteMessage", { goal: goalLabel }) : t(projection.total === projection.earned ? "allUnlocked" : hiddenAchievements.length > 0 ? "allHidden" : "noEligibleSuggestions")}</div>}
    <Focusable className="ac-native-up-next__toolbar-actions" flow-children="left-right" noFocusRing tabIndex={-1}>
      <DeckyOverviewMenuButton elementRef={element => { goalRef.current = element; }} label={t("goalSettings")} displayLabel={t("goalDisplay", { goal: t(goal === "beat" ? "goalBeat" : "goalMaster") })} items={goalMenu.items ?? []} deckyDialogButton />
      <DeckyOverviewMenuButton label={t("suggestions")} displayLabel={t("suggestionsDisplay")} items={suggestionMenuItems} deckyDialogButton elementRef={(element) => { suggestionsMenuRef.current = element; }} />
      <DialogButton ref={pinsButtonRef}
        {...(selectedPin ? { onOptionsActionDescription: t(selectedPin.pinned ? "unpin" : "pin"), onOptionsButton: selectedPin.onOptionsButton } : {})} onOKActionDescription={t("pinnedAchievements")}
        style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, flex: "0 0 auto", width: "auto", height: 40, padding: "0 12px", fontSize: 15, whiteSpace: "nowrap" }}
        onClick={() => {
          const trigger = pinsButtonRef.current;
          openDeckyNativePinnedAchievementsModal({ providerId: "retroachievements", locale,
            resolveNativeTarget: (pin) => {
              const appId = pin.providerId === "steam" ? Number(pin.gameId)
                : pin.gameId === projection.raGameId ? Number(projection.appId) : resolvePinAppId?.(pin.gameId);
              return appId === undefined ? undefined : { appId, surface: "up-next", originKey: "pins", origin: trigger,
                targetId: pin.providerId === "retroachievements" ? `ra:${pin.achievementId}` : pin.achievementId };
            },
            onClose: () => { requestDeckySteamGamepadFocusAfterMount(trigger); },
          });
        }}>
        <span aria-hidden="true" style={{ display: "inline-flex" }}><DeckyUpNextPinIcon /></span>
        {t("pinnedAchievements")}
      </DialogButton>
    <Focusable ref={(element) => { browseRef.current = element; }} className="ac-native-up-next__browse" role="link" onOKActionDescription={t("achievements")} onActivate={browse} onClick={browse}>{t("allAchievements")}</Focusable></Focusable>
  </div>;
}

const SuggestionCard = memo(function SuggestionCard({
  suggestion, mode, canPin, selected, focused, actions, suggestionRefs, lastFocusedSuggestionIdRef, setFocusedSuggestionId,
}: {
  suggestion: ReturnType<typeof selectGameOverviewSuggestions>[number];
  mode: NativeRetroAchievementsProjection["mode"];
  canPin: boolean;
  selected: boolean;
  focused: boolean;
  locale: ReturnType<typeof readNativeSteamLocale>;
  actions: { current: { togglePin(id: string): void; skipSuggestion(id: string, restore: boolean): void; browseAchievement(id: string): void } };
  suggestionRefs: { current: Map<string, HTMLDivElement> };
  lastFocusedSuggestionIdRef: { current: string | null };
  setFocusedSuggestionId: React.Dispatch<React.SetStateAction<string | null>>;
}) {
  const { achievement } = suggestion;
  const pinAction = createUpNextPinAction(suggestion, mode, canPin ? (id) => actions.current.togglePin(id) : undefined);
  return <Focusable
    ref={(element) => { if (element === null) suggestionRefs.current.delete(achievement.achievementId); else suggestionRefs.current.set(achievement.achievementId, element); }}
    className="ac-native-up-next__item"
    data-ac-native-up-next-id={achievement.achievementId}
    data-ac-selected={selected || undefined}
    role="button"
    aria-label={[t("showNamedAchievement", { name: achievement.title }), getNativeAchievementTypeLabel(achievement.classification)].filter(Boolean).join(", ")}
    onOKActionDescription={t("achievements")}
    {...(focused ? {
      ...(pinAction === undefined ? {} : { onOptionsActionDescription: t(pinAction.pinned ? "unpin" : "pin"), onOptionsButton: pinAction.onOptionsButton }),
      onSecondaryActionDescription: t("skip"),
      onSecondaryButton: (event: GamepadEvent) => {
        event.preventDefault();
        event.stopPropagation();
        if (!event.detail.is_repeat) actions.current.skipSuggestion(achievement.achievementId, true);
      },
    } : {})}
    onFocus={() => { lastFocusedSuggestionIdRef.current = achievement.achievementId; setFocusedSuggestionId(achievement.achievementId); }}
    onGamepadFocus={() => {
      lastFocusedSuggestionIdRef.current = achievement.achievementId;
      setFocusedSuggestionId(achievement.achievementId);
      const item = suggestionRefs.current.get(achievement.achievementId);
      const rail = item?.parentElement;
      if (!item || !rail) return;
      const offset = item.getBoundingClientRect().left - rail.getBoundingClientRect().left;
      if (offset < 0) rail.scrollLeft += offset;
      else if (offset + item.offsetWidth > rail.clientWidth) rail.scrollLeft += offset + item.offsetWidth - rail.clientWidth;
    }}
    onBlur={() => setFocusedSuggestionId((current) => current === achievement.achievementId ? null : current)}
    onGamepadBlur={() => setFocusedSuggestionId((current) => current === achievement.achievementId ? null : current)}
    onActivate={() => actions.current.browseAchievement(achievement.achievementId)}
    onClick={() => actions.current.browseAchievement(achievement.achievementId)}
  >
    {achievement.badgeImageUrl ? <img loading="lazy" decoding="async" className="ac-native-up-next__badge" src={achievement.badgeImageUrl} alt="" /> : <span className="ac-native-up-next__badge" aria-hidden="true" />}
    <span className="ac-native-up-next__copy"><span className="ac-native-up-next__title-row">{suggestion.pinned ? <DeckyUpNextPinIcon /> : null}<span className="ac-native-up-next__name">{achievement.title}</span>{getAchievementTypeBadgeDescriptor(achievement.classification) ? <span className="ac-native-up-next__classification"><DeckyNativeAchievementTypeLabel classification={achievement.classification} /></span> : null}</span><span className="ac-native-up-next__description">{achievement.description}</span></span>
  </Focusable>;
});
