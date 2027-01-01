import { Focusable, GamepadButton, type GamepadEvent } from "@decky/ui";
import { Fragment, forwardRef, useEffect, useRef, type HTMLAttributes, type ReactNode, type RefObject } from "react";
import { DeckyQamDesignIcon, type DeckyQamDesignIconName } from "./decky-qam-design-icon";
import { playDeckySteamNavigationSound } from "./decky-steam-navigation-sound";

type ButtonProps = Omit<HTMLAttributes<HTMLDivElement>, "onClick" | "onSelect"> & {
  children: ReactNode;
  disabled?: boolean;
  onSelect: () => void;
  readonly onGamepadFocus?: (() => void) | undefined;
};

export const CommunityButton = forwardRef<HTMLDivElement, ButtonProps>(function CommunityButton(
  { disabled, onSelect, onGamepadFocus, className = "", ...props },
  ref,
) {
  const select = () => {
    if (!disabled) onSelect();
  };
  return (
    <Focusable
      {...props}
      ref={ref}
      role={props.role ?? "button"}
      className={"ac-community-control " + className}
      aria-disabled={disabled}
      noFocusRing
      focusClassName="ac-community-control-focused"
      {...{ focusable: !disabled }}
      tabIndex={0}
      {...(onGamepadFocus && {onGamepadFocus})}
      onActivate={select}
      onClick={select}
    />
  );
});

const communityScopes = ["community", "following", "friends"] as const;
type CommunityScope = typeof communityScopes[number];

export function onCommunityScopeTrigger(event: GamepadEvent, current: string, onChange: (scope: CommunityScope) => void) {
  const { button, is_repeat } = event.detail;
  const left = button === GamepadButton.TRIGGER_LEFT;
  if ((!left && button !== GamepadButton.TRIGGER_RIGHT) || event.defaultPrevented) return;
  event.preventDefault();
  event.stopPropagation();
  if (is_repeat) return;

  const index = communityScopes.findIndex(scope => scope === current);
  const last = communityScopes.length - 1;
  const next = index === -1
    ? (left ? last : 0)
    : (index + (left ? last : 1)) % communityScopes.length;
  onChange(communityScopes[next]!);
}

export function useCommunityScopeTriggers(
  root: RefObject<HTMLDivElement | null>,
  scope: string,
  onChange: (scope: CommunityScope) => void,
) {
  const handler = useRef({ scope, onChange });
  handler.current = { scope, onChange };
  useEffect(() => {
    const panel = root.current;
    if (!panel) return;
    // The active tab header and the scroll content share the same scope shortcuts.
    const container = panel.closest("[data-ac-community]") ?? panel;
    function handle(input: Event) {
      const current = handler.current;
      onCommunityScopeTrigger(input as GamepadEvent, current.scope, next => {
        current.onChange(next);
        playDeckySteamNavigationSound(container.ownerDocument);
      });
    }
    const options = { capture: true };
    container.addEventListener("vgp_onbuttondown", handle, options);
    return () => container.removeEventListener("vgp_onbuttondown", handle, options);
  }, [root]);
}

export function CommunityScopes<Scope extends string>({
  value,
  options,
  onChange,
  label,
  safetyEntry,
}: {
  value: Scope;
  options: readonly { value: Scope; label: string; icon?: DeckyQamDesignIconName }[];
  onChange: (scope: Scope) => void;
  label: string;
  safetyEntry?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="ac-community-scopes">
      <kbd className="ac-community-trigger-hint" aria-hidden="true">LT</kbd>
      {options.map(option => option.icon
        ? <Fragment key={option.value}>
          <kbd className="ac-community-trigger-hint" aria-hidden="true">RT</kbd>
          <CommunityButton
            aria-pressed={option.value === value}
            aria-label={option.label}
            title={option.label}
            className="ac-community-scope-icon"
            data-ac-community-entry={safetyEntry || undefined}
            data-ac-community-safety
            onSelect={() => onChange(option.value)}
          >
            <DeckyQamDesignIcon name={option.icon} size="sm" />
          </CommunityButton>
        </Fragment>
        : <button
          key={option.value}
          type="button"
          className="ac-community-control"
          tabIndex={-1}
          aria-pressed={option.value === value}
          data-ac-community-scope={option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      )}
      {!options.some(option => option.icon) && <kbd className="ac-community-trigger-hint" aria-hidden="true">RT</kbd>}
    </div>
  );
}

export function CommunityPager({
  previous,
  next,
  label,
  onPrevious,
  onNext,
  disabled,
}: {
  previous: string;
  next: string;
  label: string;
  onPrevious?: (() => void) | undefined;
  onNext?: (() => void) | undefined;
  disabled: boolean;
}) {
  return (
    <Focusable tabIndex={-1} flow-children="left-right" className="ac-community-pager">
      <CommunityButton
        data-ac-community-previous=""
        disabled={disabled || !onPrevious}
        onSelect={() => onPrevious?.()}
      >
        {previous}
      </CommunityButton>
      <span aria-live="polite">{label}</span>
      <CommunityButton data-ac-community-next="" disabled={disabled || !onNext} onSelect={() => onNext?.()}>
        {next}
      </CommunityButton>
    </Focusable>
  );
}

export function CommunityNotice({
  children,
  retryLabel,
  onRetry,
}: {
  children: ReactNode;
  retryLabel?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="ac-community-notice">
      <div role="status">{children}</div>
      {onRetry && <CommunityButton onSelect={onRetry}>{retryLabel}</CommunityButton>}
    </div>
  );
}

export const communityPlayerStyles = `
  .ac-community-social { display:grid; gap:8px; min-width:0; color:inherit; margin:5px; font-size:15px; }
  .ac-community-social [flow-children=vertical] { min-width:0; }
  :is(.ac-community-social,.ac-community-scopes) .ac-community-control {
    display:flex; align-items:center; justify-content:center; gap:8px;
    box-sizing:border-box; min-width:0; min-height:38px; padding:7px 12px;
    border:1px solid rgba(147,175,218,.21); border-radius:8px;
    background:rgba(22,39,62,.85); color:#e4edfc;
    font:inherit; font-size:.94em; font-weight:650; line-height:1.2;
    cursor:pointer; outline:none; text-align:center;
  }
  .ac-community-social .ac-community-control[aria-disabled=true] {
    opacity:.55; cursor:default;
  }
  :is(.ac-community-social,.ac-community-scopes) .ac-community-control:hover { background:#294967; }
  :is(.ac-community-social,.ac-community-scopes) .ac-community-control:is(:focus-visible,.gpfocus,.ac-community-control-focused) {
    border-color:#a9d8ff; background:#294e75; color:#fff;
    box-shadow:0 0 0 2px #a9d8ff; outline:none;
  }
  .ac-community-scopes {
    display:flex; align-items:center; gap:6px; justify-self:start; max-width:100%; flex-wrap:wrap;
  }
  .ac-community-trigger-hint {
    align-self:center; font-weight:600; line-height:1.1; font-family:inherit; font-size:11px;
    color:#d5e0ee; padding:3px 4px; background:#ffffff19; border:1px solid #ffffff48; border-radius:4px;
  }
  .ac-community-scopes .ac-community-control[aria-pressed=true] {
    border-color:#9171da; background:#503882; color:#fff;
  }
  .ac-community-scopes .ac-community-scope-icon { padding-inline:11px; }
  :is([data-ac-cloud-controls="ac-cloud-leaderboard"],.ac-community-scopes-fluid) .ac-community-scopes {
    display:grid; grid-template-columns:auto minmax(0,1fr) minmax(0,1.5fr) minmax(0,1fr) auto;
    align-items:stretch; justify-self:stretch; gap:4px;
  }
  :is([data-ac-cloud-controls="ac-cloud-leaderboard"],.ac-community-scopes-fluid) .ac-community-scopes .ac-community-control {
    padding:4px 2px; min-height:32px; border-radius:6px; font-size:.87em; overflow-wrap:anywhere;
  }
  .ac-community-search {
    display:grid; grid-template-columns:minmax(0, 1fr) auto; gap:8px; align-items:end;
    max-width:560px;
  }
  .ac-community-search > :first-child { min-width:0; }
  .ac-community-search .ac-community-control { min-height:42px; }
  .ac-community-player-list { display:grid; gap:6px; min-width:0; }
  .ac-community-player-row {
    display:grid; min-width:0; gap:3px; border-radius:9px;
  }
  .ac-community-social .ac-community-player-heading {
    width:100%; min-height:43px; padding:6px 12px; justify-content:flex-start;
    text-align:start; background:rgba(24,43,66,.72);
  }
  .ac-community-player-heading[aria-expanded=true] { border-color:#5488b9; }
  .ac-community-player-heading strong { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .ac-community-player-leading { flex:none; display:grid; place-items:center; min-width:28px; color:#a5cdff; }
  .ac-community-player-badge {
    flex:none; margin-inline-start:auto; color:#c3d6ef; font-size:.84em; text-align:end;
  }
  .ac-community-player-chevron { flex:none; display:grid; place-items:center; color:#a5bedd; }
  .ac-community-player-heading:not(:has(.ac-community-player-badge)) .ac-community-player-chevron {
    margin-inline-start:auto;
  }
  .ac-community-player-details {
    display:grid; gap:8px; width:100%; box-sizing:border-box; padding:10px 12px 12px;
    border:1px solid rgba(147,175,218,.2); border-top:0; border-radius:0 0 8px 8px;
    background:rgba(13,28,47,.88);
  }
  .ac-community-player-details small, .ac-community-notice {
    color:#bcd0ea; line-height:1.4;
  }
  .ac-community-player-details .ac-community-control { justify-content:flex-start; text-align:start; }
  .ac-community-player-actions { display:grid; gap:6px; }
  .ac-community-player-actions[data-report=false] {
    grid-template-columns:repeat(2,minmax(0,1fr));
  }
  .ac-community-notice {
    display:grid; gap:8px; justify-items:start; padding:12px;
    border-radius:8px; background:rgba(15,28,45,.64);
  }
  .ac-community-pager {
    display:grid; grid-template-columns:1fr auto 1fr; gap:10px; align-items:center;
    color:#c3d6ef; font-variant-numeric:tabular-nums;
  }
  .ac-community-pager .ac-community-control:first-child { justify-self:start; }
  .ac-community-pager .ac-community-control:last-child { justify-self:end; }
  .ac-community-ranking-summary {
    display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:center; gap:8px 20px;
    padding:12px 14px; border:1px solid rgba(127,179,241,.3); border-radius:10px;
    background:linear-gradient(110deg,#5b379a,#20456f);
  }
  .ac-community-ranking-summary h3 { margin:0 0 3px; color:#fff; font-size:1.05em; }
  .ac-community-ranking-summary small { color:#c3d6ef; line-height:1.4; }
  .ac-community-ranking-my-place { display:flex; flex-wrap:wrap; gap:8px 18px; align-items:center; }
  .ac-community-ranking-my-place span { display:grid; gap:2px; color:#c3d6ef; font-size:.8em; }
  .ac-community-ranking-my-place strong { color:#fff; font-size:1.3em; font-variant-numeric:tabular-nums; }
  .ac-community-ranking-row[data-self=true] .ac-community-player-heading {
    border-color:#5488b9; background:#1e3d60;
  }
  .ac-community-ranking-position { min-width:32px; text-align:center; font-variant-numeric:tabular-nums; }
  .ac-community-ranking-position[data-rank="1"] { color:#ffda8a; }
  .ac-community-ranking-position[data-rank="2"] { color:#e1e9fa; }
  .ac-community-ranking-position[data-rank="3"] { color:#f1ba9c; }
  .ac-community-ranking-points { color:#c3d6ef; font-variant-numeric:tabular-nums; }
  .ac-community-ranking-you {
    margin-inline-start:5px; padding:2px 6px; border-radius:4px;
    background:#41658e; color:#fff; font-size:.78em; font-weight:600; vertical-align:middle;
  }
  @media (max-width: 430px) {
    .ac-community-scopes { gap:3px; }
    .ac-community-scopes .ac-community-control { padding-inline:7px; }
    .ac-community-ranking-summary { grid-template-columns:minmax(0,1fr); align-items:start; }
  }
`;
