import { AcLevel } from "./ac-level";
import { Focusable, type GamepadEvent } from "@decky/ui";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { AchievementCompanionTheme } from "@core/settings";
import { registerCompactProviderCancelCallback } from "./decky-compact-cancel-bridge";
import { scrollDeckyFocusTargetIntoView, scrollDeckyFocusTargetToTop } from "./decky-focus-scroll";
import { DeckyQamDesignIcon, type DeckyQamDesignIconName } from "./decky-qam-design-icon";
import { getDeckyQamProviderPalette } from "./decky-qam-provider-palette";
import { getQamGroupedRowFocusCss } from "./decky-qam-theme";
import { useDeckyResponsiveSurface } from "./decky-responsive-surface";
import { TopAlignedScrollViewport } from "./decky-scroll-viewport";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { nativeSteamText as t } from "./native-localization";

export type AcCloudRow<Action extends string> = {
  action: Action;
  label: string;
  level?: number | undefined;
  content?: ReactNode;
  hint?: ReactNode;
  icon?: DeckyQamDesignIconName;
  checked?: boolean;
  expanded?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  group?: string;
  before?: ReactNode;
  meter?: { value: number; max: number };
  result?: string;
};

type Props<Action extends string> = {
  page: "ac-cloud" | "ac-cloud-data" | "ac-cloud-profile" | "ac-cloud-account" | "ac-cloud-privacy" | "ac-cloud-delete"
    | "ac-cloud-players" | "ac-cloud-find" | "ac-cloud-player" | "ac-cloud-report" | "ac-cloud-blocked" | "ac-cloud-weekly"
    | "ac-cloud-leaderboard";
  tabs?: { action: Action; label: string; selected: boolean }[];
  tabLabel?: string;
  afterTabs?: ReactNode;
  scopeTriggers?: (event: GamepadEvent) => void;
  theme: AchievementCompanionTheme;
  rows: AcCloudRow<Action>[];
  preferred?: Action | "back" | undefined;
  focusInput?: boolean;
  loading?: boolean;
  pending: Action | undefined;
  busy: boolean;
  backLabel?: string;
  backDisabled?: boolean;
  onSelect: (action: Action) => void;
  onDismiss: () => void;
  onBack: () => void;
  children: ReactNode;
};

export function AcCloudPage<Action extends string>({
  page, theme, rows, tabs, tabLabel, afterTabs, scopeTriggers, preferred, focusInput, loading, pending, busy, backLabel, backDisabled, onSelect, onDismiss, onBack, children,
}: Props<Action>) {
  const root = useRef<HTMLDivElement | null>(null);
  const target = useRef<HTMLDivElement | null>(null);
  const layoutRef = useDeckyResponsiveSurface("qam", root);
  const cancel = backDisabled ? () => {} : pending ? onDismiss : onBack;
  const initial = preferred ?? tabs?.find(tab => tab.selected)?.action ?? rows[0]?.action;
  const entries: AcCloudRow<Action | "back">[] = [...rows, {
    action: "back", label: backLabel ?? t("qamGamesBack"), disabled: !!backDisabled,
  }];
  useLayoutEffect(() => registerCompactProviderCancelCallback(root.current, cancel), [cancel]);
  // Restore focus when entering or returning from a subpage, without
  // stealing focus on background checks or a changed switch value.
  const ready = !loading || !!preferred;
  useLayoutEffect(() => {
    if (!ready) return;
    const field = focusInput ? root.current?.querySelector<HTMLInputElement>("input") : undefined;
    return requestDeckySteamGamepadFocusAfterMount(field ?? target.current);
  }, [page, ready, focusInput]);
  // Loading a profile or the device list can shift the focused row without
  // firing another focus event. Keep that row visible without moving selection.
  useLayoutEffect(() => {
    const focused = root.current?.querySelector<HTMLElement>("[data-ac-cloud-action].gpfocus");
    if (focused && focused.dataset["acCloudAction"] !== initial) scrollDeckyFocusTargetIntoView(focused);
  }, [initial, rows.length]);
  const feedback = rows.find(row => row.result);
  const resized = pending ?? feedback?.action;
  useLayoutEffect(() => {
    if (!resized) return;
    const row = root.current?.querySelector<HTMLElement>(`[data-ac-cloud-action="${resized}"]`);
    if (pending || row?.matches(":focus, .gpfocus")) scrollDeckyFocusTargetIntoView(row ?? null);
  }, [resized, feedback?.result, pending]);

  return <TopAlignedScrollViewport scrollKey={page}>
    <Focusable ref={layoutRef} tabIndex={-1} flow-children="vertical" onCancel={cancel} {...(scopeTriggers && { onButtonDown: scopeTriggers })} data-ac-cloud-controls={page}
      style={getDeckyQamProviderPalette(theme === "ac-steam-decky" ? "ac-steam" : theme)}>
      <style>{cloudStyles}</style>
      <header>{children}</header>
      {tabs && <Focusable flow-children="horizontal" role="tablist" tabIndex={-1} aria-label={tabLabel} className="ac-cloud-tabs">
        {tabs.map(({ action, label, selected }) => {
          const preferredFocus = ready && action === initial;
          return <Focusable key={action} ref={preferredFocus ? target : undefined}
            role="tab" aria-selected={selected} data-ac-cloud-action={action} tabIndex={0} noFocusRing
            preferredFocus={preferredFocus} onGamepadFocus={event => {
              scrollDeckyFocusTargetToTop(event.currentTarget);
            }} onActivate={() => onSelect(action)} onClick={() => onSelect(action)}>
            {label}
          </Focusable>;
        })}
      </Focusable>}
      {afterTabs}
      <div className="ac-cloud-list">
        {entries.map(({ action, label, icon, hint, checked, expanded, disabled, readOnly, group, result, before, meter, content, level }, index) => {
          const focus = (element: EventTarget | null) => index === 0 && !pending && !tabs
            ? scrollDeckyFocusTargetToTop(element) : scrollDeckyFocusTargetIntoView(element);
          const blocked = readOnly || disabled || (busy && action !== "back");
          const select = () => {
            if (blocked) return;
            if (action === "back") onBack();
            else onSelect(action);
          };
          const preferredFocus = ready && action === (initial ?? "back");
          // A profile may appear above Sync after the first status response.
          // Keep the focused switch mounted across both the insert and a toggle.
          const rowKey = action === "enable" || action === "pause" ? "sync-permission" : action;
          return <div key={rowKey} className="ac-cloud-entry">
            {group && <div className="ac-cloud-group">{group}</div>}
            {before}
            <Focusable ref={preferredFocus ? target : undefined}
              role={readOnly ? "group" : checked === undefined ? "button" : "switch"}
              aria-checked={checked} aria-expanded={expanded} aria-disabled={readOnly ? undefined : !!blocked}
              data-ac-cloud-action={action} tabIndex={0} noFocusRing preferredFocus={preferredFocus && !focusInput}
              onActivate={select} onClick={select}
              onBlur={() => { if (pending === action) onDismiss(); }}
              onFocus={event => focus(event.currentTarget)} onGamepadFocus={event => focus(event.currentTarget)}>
              {content ?? <div className="ac-cloud-label">
                {icon && <DeckyQamDesignIcon name={icon} size="sm" />}
                <strong>{label}</strong><AcLevel level={level} />
                {meter && <span className="ac-cloud-score">{meter.value} / {meter.max}</span>}
                {(action === "data" || action === "weekly" || action === "leaderboard" || action === "profile" || action === "players" || action === "account" || action === "notice") &&
                  <DeckyQamDesignIcon name="chevron-right" size="sm" />}
                {checked !== undefined && <span className="ac-cloud-switch" aria-hidden="true" />}
              </div>}
              {meter && <div className="ac-cloud-meter" role="progressbar" aria-label={label}
                aria-valuenow={meter.value} aria-valuemin={0} aria-valuemax={meter.max}>
                <div style={{ width: `${meter.value * 100 / meter.max}%` }} />
              </div>}
              {hint && <div className="ac-cloud-hint">{hint}</div>}
              {result && <div className="ac-cloud-result" role="status">{result}</div>}
            </Focusable>
          </div>;
        })}
      </div>
    </Focusable>
  </TopAlignedScrollViewport>;
}

const cloudStyles = `
  [data-ac-cloud-controls] {
    padding: .5rem 1rem 1rem; display:grid; grid-template-columns:minmax(0,1fr); gap:.75rem;
    color:var(--ac-provider-ink); overflow-wrap:anywhere; line-height:1.3;
  }
  [data-ac-cloud-controls][data-ac-responsive-layout="compact"] { padding-inline:.75rem; }
  [data-ac-cloud-controls] header, .ac-cloud-list {
    border:1px solid var(--ac-provider-line); background:var(--ac-provider-raised); border-radius:1rem;
    overflow:hidden;
  }
  [data-ac-cloud-controls] header {
    display:grid; gap:.4rem; padding:.85rem 1rem; background:var(--ac-provider-surface);
    color:var(--ac-provider-ink-soft); font-size:.9rem;
  }
  .ac-cloud-title, .ac-cloud-title span, .ac-cloud-label { display:flex; align-items:center; gap:.5rem; }
  .ac-cloud-title { flex-wrap:wrap; color:var(--ac-provider-ink); font-size:1.1rem; }
  .ac-cloud-title span { margin-inline-start:auto; gap:.3rem; font-size:.84rem; color:var(--ac-provider-success); }
  [data-ac-cloud-controls] [role=alert] { color:var(--ac-provider-warning); }
  [data-ac-cloud-controls="ac-cloud"] { gap:.6rem; }
  [data-ac-cloud-controls="ac-cloud"] header { padding:.65rem .8rem; }
  .ac-cloud-overview-title { margin:0; font-weight:700; }
  .ac-cloud-overview-status { display:grid; gap:.25rem; }
  .ac-cloud-overview-status:empty { display:none; }
  .ac-cloud-counts { display:flex; flex-wrap:wrap; gap:.15rem .8rem; }
  .ac-cloud-counts strong { font-variant-numeric:tabular-nums; color:var(--ac-provider-ink); }
  [data-ac-cloud-action] { position:relative; padding:.85rem 1rem; cursor:pointer; font-size:1rem; }
  [data-ac-cloud-controls="ac-cloud"] [data-ac-cloud-action] {
    display:flex; flex-direction:column; justify-content:center; box-sizing:border-box; min-height:44px; padding:.5rem .8rem;
  }
  [data-ac-cloud-controls="ac-cloud-privacy"] [data-ac-cloud-action] {
    box-sizing:border-box; min-height:44px; padding:.65rem .8rem;
  }
  .ac-cloud-entry+.ac-cloud-entry { border-top:1px solid var(--ac-provider-line); }
  .ac-cloud-entry { min-width:0; }
  .ac-cloud-group { font-size:.9rem; font-weight:600; padding:.75rem 1rem .25rem; color:var(--ac-provider-success); }
  :is([data-ac-cloud-action=data],[data-ac-cloud-action=weekly],[data-ac-cloud-action=leaderboard],[data-ac-cloud-action=profile],[data-ac-cloud-action=players],[data-ac-cloud-action=account],[data-ac-cloud-action=notice])
    .ac-cloud-label > :last-child { margin-inline-start:auto; }
  .ac-profile-name { color:var(--ac-provider-ink); font-size:1.15rem; font-weight:600; }
  .ac-profile-id { font-size:.84rem; font-variant-numeric:tabular-nums; }
  .ac-profile-id span { display:block; font-family:ui-monospace,monospace; color:var(--ac-provider-ink); }
  .ac-profile-editor { padding:.65rem 1rem; border-bottom:1px solid var(--ac-provider-line); }
  .ac-profile-editor input {
    width:100%; max-width:100%; min-width:0; box-sizing:border-box;
    font-family:ui-monospace,monospace; font-size:.93rem;
  }
  .ac-profile-rules { margin-top:.4rem; font-size:.86rem; color:var(--ac-provider-ink-soft); }
  [data-ac-cloud-action][aria-disabled=true]:not(:focus):not(.gpfocus) { opacity:.68; }
  .ac-cloud-result { font-size:.89rem; margin-top:.4rem; font-weight:600; }
  .ac-cloud-hint { margin-top:.22rem; font-size:.89rem; color:var(--ac-provider-ink-soft); }
  .ac-cloud-switch { flex:none; margin-inline-start:auto; width:2.4rem; padding:.15rem; border-radius:1rem; background:var(--ac-provider-ink-quiet); }
  .ac-cloud-switch::before { content:""; display:block; width:1.1rem; height:1.1rem; border-radius:50%; background:var(--ac-provider-ground); }
  [aria-checked=true] .ac-cloud-switch { background:var(--ac-provider-success); }
  [aria-checked=true] .ac-cloud-switch::before { margin-inline-start:auto; }
  ${getQamGroupedRowFocusCss("[data-ac-cloud-action]")}
`;
