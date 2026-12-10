export const qamStateStyles = `
  [data-ac-qam-state] {
    display: grid; gap: .75rem; min-width: 0; box-sizing: border-box;
    padding: .875rem; border: 1px solid var(--ac-provider-line);
    border-radius: .75rem; background: var(--ac-provider-surface); color: var(--ac-provider-ink);
    font: 400 .9375rem/1.3 "AC Atkinson Hyperlegible Next", "AC IBM Plex Sans", system-ui, sans-serif;
  }
  [data-ac-qam-state-copy] { display: flex; align-items: flex-start; gap: .625rem; min-width: 0; }
  [data-ac-qam-state-copy] > div { min-width: 0; overflow-wrap: anywhere; }
  [data-ac-qam-state-copy] p { margin: .25rem 0 0; color: var(--ac-provider-ink-soft); }
  [data-ac-qam-state-copy] [data-ac-qam-state-detail] { font-size: .8125rem; }
  [data-ac-qam-state="error"] [data-ac-qam-state-copy] > svg { color: var(--ac-provider-danger, #ffab9d); }
  [data-ac-qam-state-inline] { padding: .625rem; gap: .5rem; }
  [data-ac-qam-state] [data-ac-qam-browse-button] {
    display: flex; align-items: center; justify-content: center; text-align: center;
    box-sizing: border-box; gap: .375rem; min-height: 2.75rem; padding: .375rem .625rem;
    border: 1px solid var(--ac-provider-line); border-radius: .625rem;
    color: var(--ac-provider-ink); background: var(--ac-provider-raised); font: inherit; font-weight: 700;
    overflow-wrap: anywhere; cursor: pointer;
  }
  [data-ac-qam-state] [data-ac-qam-browse-button]:is(.gpfocus,:focus-visible) {
    outline: 0; background: var(--ac-provider-focused);
    box-shadow: inset 0 0 0 3px var(--ac-provider-ink), inset 0 0 0 5px var(--ac-provider-ground);
  }
  [data-ac-qam-loading-region] {
    display: grid; align-items: center; padding: 1rem 0; box-sizing: border-box;
    min-height: calc(var(--ac-qam-loading-height, 16rem) - .25rem);
  }
  [data-ac-qam-loading-mark] {
    display: grid; justify-items: center; gap: 1rem; width: min(100%, 24rem); margin-inline: auto;
    text-align: center; color: var(--ac-provider-ink);
    font: 400 .9375rem/1.3 "AC Atkinson Hyperlegible Next", "AC IBM Plex Sans", system-ui, sans-serif;
  }
  [data-ac-qam-loading-emblem] {
    position: relative; display: grid; place-items: center; width: 7.5rem; height: 7.5rem;
  }
  [data-ac-qam-loading-ring] {
    position: absolute; inset: 0; width: 100%; height: 100%; fill: none; stroke-width: 7;
    transform: rotate(-90deg); animation: ac-qam-loading-ring 2400ms linear infinite;
  }
  [data-ac-qam-loading-ring] circle {
    stroke: var(--ac-qam-loading-signal); stroke-linecap: butt; stroke-dasharray: 70 244.16;
  }
  [data-ac-qam-loading-ring] circle:nth-child(even) { stroke: var(--ac-qam-loading-accent); }
  [data-ac-qam-loading-core] {
    display: grid; place-items: center; width: 62%; height: 62%; border-radius: 50%;
    background: var(--ac-provider-raised); border: 1px solid var(--ac-qam-loading-border);
  }
  [data-ac-qam-loading-copy] { display: grid; gap: .25rem; overflow-wrap: anywhere; }
  [data-ac-qam-loading-copy] strong {
    font: 600 1.75rem/1.15 "AC Chakra Petch", "AC IBM Plex Sans", system-ui, sans-serif;
  }
  [data-ac-qam-loading-copy] p { margin: 0; color: var(--ac-provider-ink-soft); }
  [data-ac-qam-loading-progress] { display: grid; gap: .5rem; width: 100%; }
  [data-ac-qam-loading-progress] > div {
    display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: .25rem .75rem;
    font-size: .8125rem; color: var(--ac-provider-ink-soft); text-align: start;
  }
  [data-ac-qam-loading-progress] > div > span:last-child {
    margin-inline-start: auto; font-variant-numeric: tabular-nums; color: var(--ac-provider-ink);
  }
  [data-ac-qam-loading-progress] progress {
    appearance: none; box-sizing: border-box; width: 100%; height: .75rem; padding: 2px;
    border: 1px solid var(--ac-qam-loading-border); border-radius: 999px;
    background: transparent; overflow: hidden;
  }
  [data-ac-qam-loading-progress] progress::-webkit-progress-bar { background: transparent; }
  [data-ac-qam-loading-progress] progress::-webkit-progress-value {
    border-radius: 999px; background: var(--ac-qam-loading-signal);
  }
  [data-ac-qam-inline-sync] {
    display: grid; gap: .5rem; color: var(--ac-provider-ink-soft);
    font: 400 .8125rem/1.3 "AC Atkinson Hyperlegible Next", "AC IBM Plex Sans", system-ui, sans-serif;
  }
  [data-ac-qam-inline-sync] > span { display: flex; align-items: center; gap: .5rem; }
  [data-ac-qam-inline-sync] svg {
    width: 1rem; height: 1rem; flex: none; fill: none; stroke: var(--ac-qam-loading-border);
    stroke-width: 3; animation: ac-qam-inline-spin 900ms linear infinite;
  }
  [data-ac-qam-inline-sync] circle + circle {
    stroke: var(--ac-qam-loading-signal); stroke-linecap: round; stroke-dasharray: 14 43;
  }
  [data-ac-qam-state-skeleton] { display: grid; gap: .5rem; }
  [data-ac-qam-state-skeleton-row] {
    display: grid; grid-template-columns: 2.75rem minmax(0,1fr); align-items: center; gap: .5rem;
    box-sizing: border-box; min-height: 3.875rem; padding: .5rem;
    border: 1px solid var(--ac-provider-line); border-radius: .75rem; background: var(--ac-provider-surface);
  }
  [data-ac-qam-state-skeleton-row] > span:first-child { height: 2.75rem; }
  [data-ac-qam-state-skeleton-row] > span:last-child { display: grid; gap: .5rem; }
  [data-ac-qam-state-skeleton-row] > span:first-child, [data-ac-qam-state-skeleton-row] i {
    border-radius: .375rem; background: var(--ac-provider-line);
    animation: ac-qam-skeleton-pulse 1400ms ease-in-out infinite;
  }
  [data-ac-qam-state-skeleton-row] i { width: 55%; height: .875rem; }
  [data-ac-qam-state-skeleton-row] i + i { width: 85%; height: .625rem; }
  @keyframes ac-qam-loading-ring { to { transform: rotate(270deg); } }
  @keyframes ac-qam-inline-spin { to { transform: rotate(360deg); } }
  @keyframes ac-qam-skeleton-pulse { 50% { opacity: .45; } }
  @media (prefers-reduced-motion: reduce) {
    [data-ac-qam-loading-ring], [data-ac-qam-inline-sync] svg,
    [data-ac-qam-state-skeleton-row] > span:first-child, [data-ac-qam-state-skeleton-row] i { animation: none; }
  }
`;
