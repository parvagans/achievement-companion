import { Focusable } from "@decky/ui";
import { useEffect, useId, useRef, useState, type ReactElement } from "react";
import { focusNativeAchievementSet } from "./decky-native-achievement-jump";
import type { NativeSteamAchievementSet } from "./decky-native-steam-achievement-queries";
import { formatNativeSteamNumber, formatNativeSteamPercent, nativeSteamText as t } from "./native-localization";

export const NATIVE_ACHIEVEMENT_HERO_SET_CSS = `
.ac-native-hero-sets { max-width: 100%; }
.ac-native-hero-metrics > [data-ac-achievement-sets] { flex: 1 0 100%; min-width: 0; }
[data-ac-achievement-sets] .ac-native-hero-set-trigger > span:first-child {
  flex: 1; min-width: 0; justify-content: space-between; overflow-wrap: anywhere;
}
[data-ac-achievement-sets] .ac-native-hero-sets-count { margin-inline-start: auto; }
.ac-native-hero-sets[data-expanded] {
  flex-basis: 100%; border-top: 1px solid #cce5ff32; padding-top: .3em;
}
.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page {
  border: 1px solid transparent; border-radius: .24em; min-width: 0;
  line-height: 1.25; cursor: pointer; color: inherit;
}
.ac-native-hero-set-trigger {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
  gap: .18em .45em; min-height: 1.65em; padding: .12em .36em;
}
.ac-native-hero-set-trigger > span { display: flex; flex-wrap: wrap; align-items: center; gap: .25em .6em; }
.ac-native-hero-sets-count { color: #c4d5eb; font-size: .88em; }
.ac-native-hero-set-list {
  display: grid; grid-template-columns: minmax(0, 1fr); gap: .3em; margin-top: .35em;
  align-items: stretch;
}
[data-layout="expanded"] .ac-native-hero-set-list { grid-template-columns: repeat(auto-fit, minmax(min(100%, 16em), 1fr)); }
.ac-native-hero-set {
  display: flex; flex-direction: column; justify-content: space-between; gap: .22em; padding: .35em .5em;
  background: #04152d7b; border-color: #b8dcff2c;
}
.ac-native-hero-set-name { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .14em .5em; overflow-wrap: anywhere; }
.ac-native-hero-set-name > strong { min-width: min(100%, 8em); }
.ac-native-hero-set-name > span { display: inline-flex; align-items: center; gap: .28em; font-size: .88em; font-variant-numeric: tabular-nums; }
.ac-native-hero-set-name img { width: 1.15em; height: 1.15em; }
.ac-native-hero-set progress { width: 100%; height: .3em; }
.ac-native-hero-sets-pages { display: flex; justify-content: flex-end; align-items: center; gap: .55em; margin-top: .35em; }
.ac-native-hero-set-page { background: #04152d7b; border-color: #b8dcff2c; padding: .2em .45em; }
:is(.ac-native-hero-set-trigger,.ac-native-hero-set,.ac-native-hero-set-page):is(.gpfocus,:focus-visible) {
  background: #5783a946; border-color: #c9e6ff; outline: 1px solid #d5ecff; outline-offset: -2px;
}
.ac-native-hero-set-status { margin-top: .35em; font-size: .88em; }
`;

const isComplete = ({ model }: NativeSteamAchievementSet) => model.nTotal > 0 && model.nAchieved === model.nTotal;
const setsPerPage = 4;

export function NativeAchievementHeroSets({ sets, pane, readAward, kind = "trophy", selectedId, onSelect }: {
  readonly sets: readonly NativeSteamAchievementSet[];
  readonly pane: HTMLElement;
  readonly readAward?: (set: NativeSteamAchievementSet) => { src: string; label: string } | undefined;
  readonly kind?: "trophy" | "achievement";
  readonly selectedId?: number | undefined;
  readonly onSelect?: (id: number) => void;
}): ReactElement | null {
  const [expanded, setExpanded] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [page, setPage] = useState(0);
  const cancel = useRef<() => void>();
  const listId = useId();
  useEffect(() => () => cancel.current?.(), [pane]);
  if (sets.length < 2) return null;
  const completed = sets.filter(isComplete).length;
  const summary = t("trophySetsCompleted", { completed, total: sets.length });
  const isTrophy = kind === "trophy";
  const disclosureLabel = isTrophy ? (expanded ? "collapseTrophySets" : "expandTrophySets")
    : (expanded ? "collapseAchievementSets" : "expandAchievementSets");
  const pageCount = Math.max(1, Math.ceil(sets.length / setsPerPage));
  const visiblePage = Math.min(page, pageCount - 1);
  const goToPage = (step: number) => {
    cancel.current?.();
    setUnavailable(false);
    setPage((visiblePage + step + pageCount) % pageCount);
  };
  const toggle = () => {
    cancel.current?.();
    setUnavailable(false);
    setExpanded(value => !value);
  };
  const select = (id: number) => {
    cancel.current?.();
    setUnavailable(false);
    if (onSelect !== undefined) {
      onSelect(id);
      return;
    }
    cancel.current = focusNativeAchievementSet(pane, id, () => setUnavailable(true));
  };
  const labels = new Map<string, number>();
  for (const { name } of sets) labels.set(name, (labels.get(name) ?? 0) + 1);
  return <div className="ac-native-hero-sets" data-ac-achievement-sets={isTrophy ? undefined : ""} data-expanded={expanded ? "" : undefined}>
    <Focusable role="button" className="ac-native-hero-set-trigger" tabIndex={0} noFocusRing aria-expanded={expanded}
      aria-controls={expanded ? listId : undefined} onActivate={toggle} onClick={toggle}
      onOKActionDescription={t(disclosureLabel)}>
      <span><strong>{t(isTrophy ? "playStationTrophySets" : "achievementSets")}</strong><span className="ac-native-hero-sets-count">{summary}</span></span>
      <span aria-hidden="true">{expanded ? "▴" : "▾"}</span>
    </Focusable>
    {expanded && <div id={listId}><Focusable tabIndex={-1} className="ac-native-hero-set-list">
      {sets.slice(visiblePage * setsPerPage, (visiblePage + 1) * setsPerPage).map((set, index) => {
        const { id, name, model } = set;
        const displayName = (labels.get(name) ?? 0) > 1 ? t("repeatedTrophySet", { name, number: visiblePage * setsPerPage + index + 1 }) : name;
        const count = `${formatNativeSteamNumber(model.nAchieved)} / ${formatNativeSteamNumber(model.nTotal)}`;
        const percent = model.nTotal > 0 ? formatNativeSteamPercent(model.nAchieved / model.nTotal) : undefined;
        const complete = isComplete(set);
        const award = readAward?.(set);
        const label = [displayName, count, percent, complete ? t("completeTrophySet") : undefined, award?.label].filter(Boolean).join(", ");
        const onActivate = () => select(id);
        return <Focusable key={id} role="button" tabIndex={0} noFocusRing className="ac-native-hero-set" data-ac-trophy-set={id}
          aria-label={label} aria-pressed={onSelect === undefined ? undefined : selectedId === id}
          onActivate={onActivate} onClick={onActivate} onOKActionDescription={t(isTrophy ? "showTrophySet" : "showAchievementSet")}>
          <span className="ac-native-hero-set-name"><strong>{displayName}</strong><span>
            {award !== undefined && <img src={award.src} alt="" title={award.label} />}
            {complete && <span aria-hidden="true">✓</span>}{count}{percent && <span>({percent})</span>}
          </span></span>
          {model.nTotal > 0 && <progress aria-hidden="true" value={model.nAchieved} max={model.nTotal} />}
        </Focusable>;
      })}
    </Focusable>
    {pageCount > 1 && <Focusable tabIndex={-1} flow-children="left-right" className="ac-native-hero-sets-pages">
      {([-1, 1] as const).map(step => {
        const label = t(step < 0 ? "previousTrophySets" : "nextTrophySets");
        return <Focusable key={step} noFocusRing role="button" className="ac-native-hero-set-page" tabIndex={0}
          aria-label={label} onOKActionDescription={label}
          onActivate={() => goToPage(step)} onClick={() => goToPage(step)}>{step < 0 ? "‹" : "›"}</Focusable>;
      })}
      <span role="status">{t("trophySetsPage", { current: visiblePage + 1, total: pageCount })}</span>
    </Focusable>}</div>}
    {unavailable && <div role="status" className="ac-native-hero-set-status">{t(isTrophy ? "trophySetNotVisible" : "achievementSetNotVisible")}</div>}
  </div>;
}
