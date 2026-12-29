import { qamProviderFontFaces } from "./decky-qam-provider-fonts";
import { getQamGroupedRowFocusCss } from "./decky-qam-theme";
import { qamStateStyles } from "./decky-qam-state-styles";

export function DeckyQamHomeStyles(): JSX.Element {
  const home = ":is([data-ac-qam-home], [data-ac-qam-game])";
  const stats = `${home}:is([data-ac-qam-view="stats"], [data-ac-ra-qam-view="stats"])`;
  return <style>{`
    ${qamProviderFontFaces}
    ${qamStateStyles}
    ${home} {
      --ac-qam-home-body: "AC Atkinson Hyperlegible Next", "AC IBM Plex Sans", system-ui, sans-serif;
      --ac-qam-home-display: "AC Chakra Petch", "AC IBM Plex Sans", system-ui, sans-serif;
      --ac-qam-home-cover-width: 5.25rem;
      --ac-qam-home-cover-height: 7rem;
      --ac-qam-home-hero-art-width: 3.25rem;
      --ac-qam-home-hero-art-height: 4.25rem;
      --ac-qam-home-ring-size: 3rem;
      --ac-qam-home-signal: var(--ac-accent, var(--ac-provider-ink));
      gap: 0.75rem !important;
    }
    ${home}[data-ac-responsive-layout="compact"] {
      --ac-qam-home-cover-width: 4.875rem;
      --ac-qam-home-cover-height: 6.5rem;
      --ac-qam-home-hero-art-width: 2.75rem;
      --ac-qam-home-hero-art-height: 3.75rem;
      --ac-qam-home-ring-size: 2.75rem;
      padding-inline: 0.75rem !important;
    }
    ${home}[data-ac-responsive-layout="expanded"] {
      --ac-qam-home-cover-width: 6rem;
      --ac-qam-home-cover-height: 8rem;
      --ac-qam-home-hero-art-width: 4rem;
      --ac-qam-home-hero-art-height: 5.5rem;
      --ac-qam-home-ring-size: 3.75rem;
    }
    ${home} [data-ac-qam-home-heading] { display: grid; gap: 0.125rem; min-width: 0; }
    ${home} [data-ac-qam-home-heading] > span,
    ${home} [data-ac-qam-home-hero-eyebrow],
    ${home} [data-ac-qam-home-section-title] {
      color: var(--ac-provider-ink-quiet);
      font: 600 0.8125rem/1.2 var(--ac-qam-home-display);
      letter-spacing: 0.075em;
      text-transform: uppercase;
      overflow-wrap: anywhere;
    }
    ${home} [data-ac-qam-home-heading] > span,
    ${home} [data-ac-qam-home-hero-eyebrow] { color: var(--ac-qam-home-signal); }
    ${home} [data-ac-qam-home-heading] > h2 {
      color: var(--ac-provider-ink); margin: 0;
      font: 700 1.25rem/1.15 var(--ac-qam-home-body);
    }
    ${home} [data-ac-qam-home-stats] { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.5rem; }
    ${home} [data-ac-qam-home-stat] {
      display: grid; grid-template-columns: 2.25rem minmax(0, 1fr); align-items: center;
      gap: 0.5rem; min-width: 0; min-height: 4.25rem; padding: 0.625rem 0.75rem;
      box-sizing: border-box; border: 1px solid var(--ac-provider-line); border-radius: 0.75rem;
      background: var(--ac-provider-raised); color: var(--ac-provider-ink);
    }
    ${home}[data-ac-qam-home="steam"] [data-ac-qam-home-stat] { padding-inline: 0.625rem; }
    ${home} [data-ac-qam-home-stat] > [data-ac-qam-design-icon] { color: var(--ac-qam-home-signal); }
    ${home} [data-ac-qam-home-stat-copy] { display: grid; gap: 0.2rem; min-width: 0; }
    ${home} [data-ac-qam-home-stat-copy] > span {
      color: var(--ac-provider-ink-soft); font: 500 0.8125rem/1.2 var(--ac-qam-home-body); overflow-wrap: anywhere;
    }
    ${home} [data-ac-qam-home-stat-copy] > strong {
      font: 700 1.25rem/1.1 var(--ac-qam-home-body);
      font-variant-numeric: tabular-nums; overflow-wrap: anywhere;
    }
    ${home} [data-ac-qam-home-stats] > [data-ac-qam-home-stat] { height: 4.25rem; }
    ${home} [data-ac-qam-home-stats] [data-ac-qam-home-stat-copy] > :is(span, strong) {
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    ${stats} [data-ac-qam-stats-stop]:is(.gpfocus,:focus-visible) [data-ac-qam-home-section-title] {
      color: var(--ac-qam-home-signal); padding-inline-start: 0.5rem; border-inline-start: 3px solid currentColor;
    }
    ${stats} [data-ac-qam-stats-grid] { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.5rem; }
    ${stats} [data-ac-qam-home-stat] {
      container-type: inline-size;
      grid-template: "icon label" minmax(2rem, 1fr) "value value" auto / 1.125rem minmax(0, 1fr);
      column-gap: 0.375rem; row-gap: 0.25rem; padding: 0.5rem 0.625rem 0.625rem;
    }
    ${stats} [data-ac-qam-home-stat]:has([data-ac-qam-stat-detail]) {
      grid-template-areas: "icon label" "value value" "detail detail";
    }
    ${stats} [data-ac-qam-home-stat] > svg {
      grid-area: icon; width: 1.125rem; height: 1.125rem;
    }
    ${stats} [data-ac-qam-home-stat-copy] { display: contents; }
    ${stats} [data-ac-qam-stat-label] {
      grid-area: label; overflow-wrap: anywhere; hyphens: auto;
    }
    ${stats} [data-ac-qam-home-stat-copy] > strong {
      grid-area: value; font-size: clamp(0.8125rem, calc(160cqi / var(--ac-stat-value-length, 8)), 1.25rem);
    }
    ${stats} [data-ac-qam-stat-detail] { grid-area: detail; }
    ${stats} [data-ac-qam-stat-trend] { margin-inline-end: 0.25em; color: var(--ac-provider-ink-soft); }
    ${stats} [data-ac-qam-stat-trend="up"] { color: var(--ac-provider-success); }
    ${stats} [data-ac-qam-home-stat-wide] { grid-column: 1 / -1; }
    ${stats} [data-ac-qam-stats-calendar-summary] { color: var(--ac-provider-ink-soft); font: 400 0.8125rem/1.2 var(--ac-qam-home-body); }
    ${stats} [data-ac-qam-stats-calendar-caption] { font-size: 0.8125rem !important; line-height: 1.2; }
    ${stats} [data-ac-qam-stats-game] {
      display: grid; grid-template-columns: 2.75rem minmax(0, 1fr) 1rem; align-items: center;
      gap: 0.5rem; min-width: 0; min-height: 3.875rem; padding: 0.5rem; box-sizing: border-box;
      border: 1px solid var(--ac-provider-line); border-radius: 0.75rem; background: var(--ac-provider-raised);
      color: var(--ac-provider-ink); cursor: pointer;
    }
    ${stats} [data-ac-qam-stats-game]:is(.gpfocus,:focus-visible) {
      background: var(--ac-provider-focused); box-shadow: inset 0 0 0 3px var(--ac-provider-ink);
    }
    ${stats} [data-ac-qam-stats-game-art] {
      display: grid; place-items: center; width: 2.75rem; height: 2.75rem; border-radius: 0.5rem;
      overflow: hidden; background: var(--ac-provider-surface); color: var(--ac-provider-ink-soft);
    }
    ${stats} [data-ac-stats-progress] { height: 4px; background: var(--ac-provider-ground); overflow: hidden; border-radius: 4px; margin-top: 2px; }
    ${stats} [data-ac-stats-progress] > span { display: block; height: 100%; }
    ${stats} [data-ac-qam-stats-game-copy] { display: grid; gap: 0.125rem; min-width: 0; overflow-wrap: anywhere; }
    ${stats} [data-ac-qam-stats-game-copy] > strong { font: 700 0.9375rem/1.2 var(--ac-qam-home-body); }
    ${stats} [data-ac-qam-stats-game-copy] > span { color: var(--ac-provider-ink-soft); font: 400 0.8125rem/1.2 var(--ac-qam-home-body); }
    ${home} [data-ac-qam-home-section] {
      display: flex; flex-direction: column; gap: 0.5rem; min-width: 0;
    }
    ${home} [data-ac-qam-home-section-title] { margin: 0; }
    ${home} [data-ac-qam-home-header] { display: flex; flex-direction: column; gap: 0.75rem; min-width: 0; }
    ${home}[data-ac-qam-home="steam"] [data-ac-compact-profile-header] [data-ac-qam-home-control] {
      background: var(--ac-provider-surface) !important; border-color: var(--ac-provider-line) !important;
    }
    ${home} [data-ac-qam-home-hero-surface] {
      padding: 0.75rem !important; border: 1px solid var(--ac-provider-line) !important;
      border-radius: 1rem !important; background: var(--ac-provider-raised) !important;
      color: var(--ac-provider-ink) !important;
    }
    ${home} [data-ac-qam-home-hero-identity] {
      grid-template-columns: var(--ac-qam-home-hero-art-width) minmax(0, 1fr) auto !important;
      gap: 0.375rem !important;
    }
    ${home} [data-ac-qam-home-hero-identity] strong {
      font: 700 1.25rem/1.1 var(--ac-qam-home-body) !important; letter-spacing: -0.01em; overflow-wrap: anywhere;
    }
    ${home} [data-ac-qam-home-hero-platform] {
      font: 400 0.8125rem/1.2 var(--ac-qam-home-body) !important; color: var(--ac-provider-ink-soft) !important;
    }
    ${home} [data-ac-qam-home-hero-art] {
      display: grid; place-items: center; overflow: hidden; min-width: 0;
      width: var(--ac-qam-home-hero-art-width); height: var(--ac-qam-home-hero-art-height);
      border-radius: 0.5rem; background: var(--ac-provider-surface);
    }
    ${home} [data-ac-qam-home-hero-ring] {
      position: relative; display: grid; place-items: center; width: var(--ac-qam-home-ring-size); aspect-ratio: 1;
      border-radius: 50%; background: conic-gradient(var(--ac-qam-home-signal) var(--ac-qam-home-ring-progress), var(--ac-provider-line) 0);
      font: 700 0.8125rem/1 var(--ac-qam-home-body); font-variant-numeric: tabular-nums;
    }
    ${home} [data-ac-qam-home-hero-ring]::before {
      content: ""; position: absolute; inset: 0.25rem; border-radius: inherit; background: var(--ac-provider-raised);
    }
    ${home} [data-ac-qam-home-hero-ring] > span { position: relative; }
    ${home} [data-ac-qam-home-hero-next] {
      min-height: 4.5rem; padding: 0.625rem !important; border-radius: 0.625rem !important;
      border-color: var(--ac-provider-line) !important; background: var(--ac-provider-surface) !important;
      box-shadow: none !important; justify-content: center;
    }
    ${home} [data-ac-qam-home-hero-next] [data-ac-up-next-identity] {
      grid-template-columns: 2.5rem minmax(0, 1fr) !important; gap: 0.5rem !important;
    }
    ${home} [data-ac-qam-home-hero-next] [data-ac-up-next-identity] > :only-child { grid-column: 1 / -1; }
    ${home} [data-ac-qam-home-hero-next] [data-ac-up-next-identity] > :not(:only-child):first-child {
      width: 2.5rem !important; height: 2.5rem !important;
    }
    ${home} [data-ac-qam-home-next-art] { display: grid; place-items: center; }
    ${home} [data-ac-qam-home-hero-next] [data-ac-up-next-identity] span,
    ${home} [data-ac-qam-home-hero-next] [data-ac-up-next-description],
    ${home} [data-ac-qam-home-hero-next][role="status"] :is(strong,span) {
      font: 400 0.8125rem/1.2 var(--ac-qam-home-body) !important; color: var(--ac-provider-ink-soft) !important;
    }
    ${home} [data-ac-qam-home-hero-next] [data-ac-up-next-identity] > div > span:first-child {
      font: 700 0.8125rem/1.2 var(--ac-qam-home-display) !important; color: var(--ac-qam-home-signal) !important;
    }
    ${home} [data-ac-qam-home-hero-next] [data-ac-up-next-identity] strong {
      font: 700 0.9375rem/1.2 var(--ac-qam-home-body) !important;
      display: -webkit-box !important; -webkit-box-orient: vertical; -webkit-line-clamp: 2; white-space: normal; overflow-wrap: anywhere;
    }
    ${home} [data-ac-qam-home-hero-next] [data-ac-up-next-description] { -webkit-line-clamp: 2 !important; }
    ${home} [data-ac-qam-home-hero-actions] > [role="button"] {
      box-sizing: border-box; min-height: 2.75rem !important; min-width: 2.75rem !important;
      font: 700 0.9375rem/1.2 var(--ac-qam-home-body) !important; overflow-wrap: anywhere; text-align: center;
      border: 1px solid var(--ac-provider-line) !important; border-radius: 0.625rem !important;
      background: var(--ac-provider-surface) !important; color: var(--ac-provider-ink) !important; box-shadow: none !important;
    }
    ${home} [data-ac-qam-home-hero-actions] > [role="button"]:first-child {
      background: var(--ac-qam-home-signal) !important; color: var(--ac-provider-ground) !important; gap: 0.5rem;
    }
    ${home} [data-ac-qam-home-hero-actions] > [role="button"]:last-child { padding-inline: 0 !important; white-space: nowrap; }
    ${home} [data-ac-qam-home-rail] {
      display: grid; grid-auto-flow: column; grid-auto-columns: var(--ac-qam-home-cover-width);
      align-items: flex-start;
      gap: 0.625rem; overflow-x: auto; overflow-y: hidden; min-width: 0; width: 100%; padding: 0.25rem;
      box-sizing: border-box; scroll-padding-inline: 0.25rem; scroll-snap-type: x proximity; scrollbar-width: none;
    }
    ${home} [data-ac-qam-home-rail]::-webkit-scrollbar { display: none; }
    ${home} [data-ac-qam-home-rail-frame] { position: relative; min-width: 0; }
    ${home} [data-ac-qam-home-caption-active] [data-ac-qam-home-rail] :is([data-ac-qam-home-cover-title], [data-ac-qam-home-cover-meta]) {
      visibility: hidden;
    }
    ${home} [data-ac-qam-home-cover-caption] {
      position: absolute; inset-inline: 0.25rem;
      top: calc(var(--ac-qam-home-cover-height) + 0.5rem);
      display: grid; gap: 0.25rem; pointer-events: none;
    }
    @media (prefers-reduced-motion: no-preference) {
      ${home} [data-ac-qam-home-cover-caption] { animation: ac-qam-cover-caption-enter 160ms ease-out both; }
    }
    @keyframes ac-qam-cover-caption-enter {
      from { opacity: 0; transform: translateX(0.375rem); }
      to { opacity: 1; transform: translateX(0); }
    }
    ${home}[data-ac-qam-home="steam"] [data-ac-qam-home-rail] [data-ac-qam-home-cover] {
      display: grid !important; height: auto !important; padding: 0 !important;
      border: 0 !important; background: transparent !important; box-shadow: none !important;
      outline: none !important; text-align: start;
    }
    ${home} :is([data-ac-qam-home-cover], [data-ac-qam-home-all-games]) {
      display: grid; align-content: start; gap: 0.25rem; min-width: 0; min-height: 2.75rem;
      grid-template-columns: minmax(0, 1fr);
      cursor: pointer; scroll-snap-align: start; border-radius: 0.625rem;
    }
    ${home} [data-ac-qam-home-rail] [data-ac-qam-home-all-games] {
      padding: 0 !important; border: 0 !important; background: transparent !important; box-shadow: none !important;
      display: grid !important; height: auto !important; width: 100% !important;
    }
    ${home} [data-ac-qam-home-rail] [data-ac-qam-home-all-games],
    ${home}[data-ac-qam-home="steam"] [data-ac-qam-home-rail] [data-ac-qam-home-cover] {
      gap: 0.25rem !important;
    }
    ${home} [data-ac-qam-home-all-games] [data-ac-qam-home-cover-art] {
      border-style: dashed; background: transparent;
    }
    ${home} [data-ac-qam-home-cover-art] {
      position: relative; display: grid; place-items: center; overflow: hidden; box-sizing: border-box;
      width: 100%; height: var(--ac-qam-home-cover-height); border-radius: 0.625rem;
      border: 1px solid var(--ac-provider-line); background: var(--ac-provider-raised); color: var(--ac-provider-ink-soft);
    }
    ${home} [data-ac-qam-home-cover-progress] { position: absolute; inset: auto 0 0; height: 0.25rem; background: #101113cc; }
    ${home} [data-ac-qam-home-cover-progress] > span { display: block; height: 100%; background: var(--ac-provider-success); }
    ${home} [data-ac-qam-home-cover-art]:is([data-award="mastered"], [data-award="perfected"]) [data-ac-qam-home-cover-progress] > span { background: #edbd65; }
    ${home} [data-ac-qam-home-cover-title], ${home} [data-ac-qam-home-cover-meta] {
      min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    ${home} [data-ac-qam-home-cover-title] { color: var(--ac-provider-ink); font: 700 0.9375rem/1.2 var(--ac-qam-home-body); }
    ${home} [data-ac-qam-home-cover-meta], ${home} [data-ac-qam-home-empty] {
      color: var(--ac-provider-ink-soft); font: 400 0.8125rem/1.25 var(--ac-qam-home-body);
    }
    ${home} [data-ac-qam-home-empty] { margin: 0; }
    ${home} [data-ac-qam-home-links] {
      border: 1px solid var(--ac-provider-line); border-radius: 0.875rem; overflow: hidden; background: var(--ac-provider-raised);
    }
    ${home} [data-ac-qam-home-links] > [data-ac-qam-home-control] {
      position: relative;
      border: 0 !important; border-radius: 0 !important; background: transparent !important;
      min-height: 2.75rem; padding: 0.5rem 0.75rem !important; gap: 0.5rem;
    }
    ${home} [data-ac-qam-home-links] [data-ac-qam-design-icon] { color: var(--ac-provider-ink-soft); }
    ${home} [data-ac-qam-home-links] > [data-ac-qam-home-control] + [data-ac-qam-home-control] { border-top: 1px solid var(--ac-provider-line) !important; }
    ${home} [data-ac-qam-home-control] {
      font: 700 0.9375rem/1.25 var(--ac-qam-home-body);
      color: var(--ac-provider-ink) !important;
      box-shadow: none !important; outline: none !important;
    }
    ${home} [data-ac-qam-home-control]:not([data-ac-qam-home-all-games], [data-ac-qam-home-links] > *):is(.gpfocus, :focus-visible),
    ${home} [data-ac-qam-home-hero-actions] > [role="button"]:is(.gpfocus, :focus-visible),
    ${home} [data-ac-calendar-section] [role="button"]:is(.gpfocus, :focus-visible) {
      background: var(--ac-provider-focused) !important;
      color: var(--ac-provider-ink) !important;
      box-shadow: inset 0 0 0 3px var(--ac-provider-ink) !important;
    }
    ${getQamGroupedRowFocusCss(`${home} [data-ac-qam-home-links] > [data-ac-qam-home-control]`)}
    ${home} [data-ac-qam-home-recent-unlock]:is(.gpfocus,:focus-visible) {
      background: linear-gradient(120deg, color-mix(in srgb, var(--ac-qam-home-signal) 23%, var(--ac-provider-raised)), var(--ac-provider-focused)) !important;
      box-shadow: none !important;
      outline: none !important;
    }
    ${home} :is([data-ac-qam-home-cover], [data-ac-qam-home-all-games]):is(.gpfocus, :focus-visible) [data-ac-qam-home-cover-art] {
      outline: 3px solid var(--ac-provider-ink); outline-offset: 1px;
    }
    ${home} [data-ac-qam-home-all-games]:is(.gpfocus, :focus-visible) [data-ac-qam-home-cover-art] {
      background: var(--ac-provider-focused);
    }
    ${home} [data-ac-qam-home-link-label] { flex: 1; text-align: start; overflow-wrap: anywhere; }
    ${home} [data-ac-qam-home-unlock-meta] { display: flex; align-items: center; gap: 0.25rem; min-width: 0; }
    ${home} [data-ac-qam-home-unlock-meta] [data-ac-qam-design-icon] { color: var(--ac-provider-success); }
    ${home} [data-ac-qam-home-footer] { font: 400 0.8125rem/1.25 var(--ac-qam-home-body) !important; color: var(--ac-provider-ink-quiet) !important; }
    ${home}:is([data-ac-qam-view="home"], [data-ac-ra-qam-view="home"]) [data-ac-qam-home-footer] { padding: 0.125rem 0 0 !important; }
    ${home} [data-ac-qam-home-stats-header] { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
    ${home} [data-ac-qam-home-stats-header] [data-ac-qam-home-control] {
      flex: 0 0 auto; width: auto !important; min-width: 2.75rem !important; min-height: 2.75rem !important;
      justify-content: center; padding-inline: 0.75rem !important; white-space: nowrap;
    }
    ${home} [data-ac-calendar-section] > [role="button"] { min-height: 2.75rem !important; }
    ${home} [data-ac-qam-home-completion] [data-ac-qam-stats-caption],
    ${home} [data-ac-calendar-heading] > span {
      font: 500 0.8125rem/1.2 var(--ac-qam-home-body) !important;
    }
  `}</style>;
}
