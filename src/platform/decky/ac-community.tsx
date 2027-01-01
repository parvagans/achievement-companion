import { Focusable, GamepadButton, type GamepadEvent } from "@decky/ui";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { sprintLabels } from "./ac-sprint-labels";
import { CommunityEventView } from "./ac-sprint-view";
import { openPlayer } from "./ac-player-dialog";
// import { RacePanel } from "./ac-race";
import { goalLabel, useWeeklyChallenges, WeekSummary, weeklyStyles } from "./ac-cloud-weekly-view";
import { subscribeCloudAccess, comparisonSyncEnabled } from "./ac-cloud-sync";
import { communityLabels } from "./ac-community-labels";
import { CommunityPlayers } from "./ac-community-players";
import { CommunityRankings } from "./ac-community-rankings";
import { DeckyModalScroll } from "./decky-modal-scroll";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { playDeckySteamNavigationSound } from "./decky-steam-navigation-sound";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { nativeSteamText as t, readNativeSteamLocale } from "./native-localization";

export const personalSections = ["mileRecap", "mileChallenges", "mileRecords", "mileCollections"] as const;
export type PersonalSection = typeof personalSections[number];
type Tab = "overview" | "rankings" | "players" | "challenges" | "sprint" | PersonalSection;
const sections: readonly Tab[] = ["overview", "rankings", "players", "challenges", "sprint"];

function WeeklyChallenges({ viewer }: { viewer: string }) {
  const { week, past, result, switchWeek, retry } = useWeeklyChallenges(viewer, true);
  if (!week) return <div role="status" className="ac-community-status">
    {result === "disabled" ? t("acWeeklySync") : result === "error" ? t("acWeeklyError") : t("qamChecking")}
    {result === "error" && <Focusable role="button" tabIndex={0} onActivate={retry} onClick={retry} data-ac-community-entry>{t("qamGamesRetry")}</Focusable>}
  </div>;
  const other = t(past ? "acWeeklyCurrent" : "acWeeklyPast");
  return <div className="ac-community-week">
    <style>{weeklyStyles}</style>
    <Focusable role="button" tabIndex={0} noFocusRing className="ac-community-switch" data-ac-community-entry
      onOKActionDescription={other} onActivate={switchWeek} onClick={switchWeek}>
      <div className="ac-weekly-status"><WeekSummary week={week} past={past} /></div>
      <strong>{other} ›</strong>
    </Focusable>
    {/* !past && <RacePanel viewer={viewer} key={viewer} /> */}
    {week.goals.map(goal => <Focusable key={goal.kind} role="group" tabIndex={0} noFocusRing
      className="ac-community-goal" {...{ focusable: true }}>
      <span>{goalLabel(goal)}</span><b>{goal.progress} / {goal.target}</b>
      <progress value={goal.progress} max={goal.target} aria-label={goalLabel(goal)} />
    </Focusable>)}
    <small>{t("acWeeklyPrivate")} · {t("acWeeklyUtc")}</small>
  </div>;
}

type Props = {
  viewer: string;
  close: () => void;
  history: ((autoFocus: boolean, openPersonal?: () => void) => ReactNode) | undefined;
  personal?: (tab: PersonalSection) => ReactNode;
};

export function AcCommunity({ viewer, close, history, personal }: Props) {
  const labels = communityLabels[readNativeSteamLocale()];
  const available: readonly Tab[] = personal ? (history ? ["overview", ...personalSections] : personalSections)
    : history ? sections : sections.slice(1);
  const [tab, setTab] = useState<Tab>(history ? "overview" : personal ? "mileRecap" : "rankings");
  const panel = useRef<HTMLDivElement>(null);
  const initial = useRef(!!history);
  useLayoutEffect(() => {
    if (initial.current) return;
    const root = panel.current;
    if (!root) return;
    const findEntry = () => root.querySelector<HTMLElement>(
      "[data-ac-community-entry], [data-ac-mile-row], [data-ac-sprint-focus], [data-ac-personal-content] [tabindex=\"0\"], [data-ac-personal-card]",
    );
    const first = findEntry();
    if (first) return requestDeckySteamGamepadFocusAfterMount(first);

    // Keep bumper input inside the modal while waiting for the first row.
    const cancelFallback = requestDeckySteamGamepadFocusAfterMount(root);
    let cancelEntry: (() => void) | undefined;
    const observer = new MutationObserver(() => {
      const entry = findEntry();
      if (!entry) return;
      observer.disconnect();
      const focused = root.ownerDocument.activeElement;
      if (focused === root || focused === root.ownerDocument.body) {
        cancelFallback();
        cancelEntry = requestDeckySteamGamepadFocusAfterMount(entry);
      }
    });
    observer.observe(root, { subtree: true, childList: true });
    return () => { observer.disconnect(); cancelFallback(); cancelEntry?.(); };
  }, [tab]);
  useEffect(() => {
    if (personal) return;
    let active = true;
    const check = (changed: string) => {
      if (changed !== viewer) return;
      void comparisonSyncEnabled(viewer).catch(() => false).then(enabled => {
        if (active && (!enabled || readDeckySteamShortcutViewer() !== viewer)) close();
      });
    };
    const unsubscribe = subscribeCloudAccess(check);
    check(viewer);
    return () => { active = false; unsubscribe(); };
  }, [viewer, close, personal]);

  function select(id: Tab) {
    if (id === tab) return;
    initial.current = false;
    setTab(id);
  }
  function changeSection(event: GamepadEvent) {
    const { button, is_repeat } = event.detail;
    const left = button === GamepadButton.BUMPER_LEFT;
    if (event.defaultPrevented || (!left && button !== GamepadButton.BUMPER_RIGHT)) return;
    event.preventDefault();
    event.stopPropagation();
    if (is_repeat) return;
    const next = available[(available.indexOf(tab) + (left ? -1 : 1) + available.length) % available.length];
    if (next) {
      select(next);
      if (panel.current) playDeckySteamNavigationSound(panel.current.ownerDocument);
    }
  }
  useEffect(() => {
    const root = panel.current;
    const dialog = root?.closest('[role="dialog"]');
    if (!root || !dialog) return;
    const outsideContent = (event: Event) => {
      if (!root.contains(event.target as Node)) changeSection(event as GamepadEvent);
    };
    dialog.addEventListener("vgp_onbuttondown", outsideContent, true);
    return () => dialog.removeEventListener("vgp_onbuttondown", outsideContent, true);
  }, [tab, history]);
  return <Focusable ref={panel} noFocusRing flow-children="column" tabIndex={-1} data-ac-community={tab}
    onButtonDown={changeSection}>
    <style>{styles}</style>
    <div className="ac-community-tabs">
      <kbd aria-hidden="true">L1</kbd>
      <div role="tablist" aria-label={personal ? t(history ? "mileHistory" : "milePersonalHub") : labels.title} data-ac-modal-tablist>
        {available.map(id => <button key={id} type="button" role="tab" tabIndex={-1} aria-selected={id === tab}
          onClick={() => select(id)}>
          {id === "rankings" ? t("acRankingsTitle") : id === "sprint" ? sprintLabels[readNativeSteamLocale()].tab
            : id === "overview" || id === "players" || id === "challenges" ? labels[id] : t(id)}
        </button>)}
      </div>
      <kbd aria-hidden="true">R1</kbd>
    </div>
    {tab === "overview" ? history?.(initial.current, personal ? () => select("mileRecap") : undefined)
      : personal && (personalSections as readonly string[]).includes(tab) ? personal(tab as PersonalSection) : <DeckyModalScroll key={tab} kind="achievement-details">
      {tab === "rankings" ? <CommunityRankings viewer={viewer} /> : tab === "players" ? <CommunityPlayers viewer={viewer} />
        : tab === "sprint" ? <CommunityEventView key={viewer} viewer={viewer}
            openPlayer={(player,launcher)=>openPlayer(viewer,player,launcher)}/> : <WeeklyChallenges viewer={viewer} />}
    </DeckyModalScroll>}
  </Focusable>;
}

const styles = `
  [data-ac-community] { display:flex; flex:1; min-height:0; flex-direction:column; min-width:0; }
  [data-ac-community="overview"] [data-ac-scroll-content] > h3 { margin:9px 4px; font-size:16px; }
  .ac-community-tabs { display:flex; align-items:center; gap:9px; flex:none; margin:0 4px 7px; }
  .ac-community-tabs kbd { color:#d5e0ee; font-weight:600; line-height:1.1; font-family:inherit; font-size:12px;
    padding:3px 5px; background:#ffffff19; border:1px solid #ffffff48; border-radius:5px; }
  .ac-community-tabs [data-ac-modal-tablist] {
    display:flex; flex:1; min-width:0; gap:4px;
  }
  .ac-community-tabs [role=tab] {
    flex:1 1 0; min-width:0; min-height:32px; padding:4px 6px; border:0; border-radius:6px;
    background:#ffffff14; color:#e4edfc; font:inherit; font-size:14px; line-height:1.15;
    overflow-wrap:anywhere; cursor:pointer;
  }
  .ac-community-tabs [aria-selected=true] { background:#64439d; color:#fff; }
  .ac-community-week,.ac-community-status { margin:5px; display:grid; gap:7px; font-size:15px; }
  .ac-community-switch,.ac-community-goal { background:#ffffff10; border-radius:9px; padding:9px 14px; align-items:center;
    display:grid; gap:4px 12px; grid-template-columns: minmax(0,1fr) auto; }
  .ac-community-switch { background:linear-gradient(110deg,#5b379a,#20456f); color:white; cursor:pointer; }
  .ac-community-switch strong { font-size:15px; }
  .ac-community-goal progress { grid-column:1/-1; width:100%; height:5px; accent-color:#80e7e2; }
  .ac-community-week .gpfocus { outline:2px solid #fff; outline-offset:1px; }
  .ac-community-week small { color:#c4d2df; font-size:13px; }
  @media (max-height: 610px) {
    .ac-community-week { gap:5px; line-height:1.2; }
    .ac-community-switch,.ac-community-goal { padding-block:6px; row-gap:3px; }
  }
`;
