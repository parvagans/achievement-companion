export const medalCss = `
.ac-medal { --ms: 56px; position: relative; display: inline-block; flex: none; width: var(--ms); height: var(--ms); isolation: isolate; font-family: inherit; }
.ac-medal[data-plate] { margin-bottom: 10px; }
.ac-medal__rim { position: absolute; inset: 0; display: block; padding: max(2px, calc(var(--ms) * .055)); box-sizing: border-box; background: linear-gradient(140deg, #fff 0%, var(--mk) 24%, var(--mk) 100%); border-radius: 22%; }
.ac-medal__face { display: grid; place-items: center; width: 100%; height: 100%; overflow: hidden; border-radius: 18%; background: radial-gradient(circle at 50% 35%, color-mix(in srgb, var(--mk) 42%, #10142b), #10142b 75%); }
.ac-medal__face > img, .ac-medal[data-art] .ac-medal__face > svg { display: block; width: 100%; height: 100%; object-fit: cover; }
.ac-medal[data-kind="rare"] .ac-medal__rim, .ac-medal[data-kind="rare"] .ac-medal__face { border-radius: 0; clip-path: polygon(24% 0, 76% 0, 100% 24%, 100% 76%, 76% 100%, 24% 100%, 0 76%, 0 24%); }
.ac-medal[data-kind="ultra"] .ac-medal__rim, .ac-medal[data-kind="ultra"] .ac-medal__face { border-radius: 0; clip-path: polygon(50% 0, 96% 25%, 96% 75%, 50% 100%, 4% 75%, 4% 25%); }
.ac-medal[data-kind="streak"] .ac-medal__rim, .ac-medal[data-kind="streak"] .ac-medal__face { border-radius: 50%; }
.ac-medal[data-kind="personal"] .ac-medal__rim, .ac-medal[data-kind="personal"] .ac-medal__face { border-radius: 0; clip-path: polygon(0 0, 100% 0, 100% 68%, 50% 100%, 0 68%); }
.ac-medal[data-kind="completed"] .ac-medal__rim, .ac-medal[data-kind="completed"] .ac-medal__face { border-radius: 0; clip-path: polygon(50.00% 0.00%, 58.58% 6.85%, 69.13% 3.81%, 74.45% 13.42%, 85.36% 14.64%, 86.58% 25.55%, 96.19% 30.87%, 93.15% 41.42%, 100.00% 50.00%, 93.15% 58.58%, 96.19% 69.13%, 86.58% 74.45%, 85.36% 85.36%, 74.45% 86.58%, 69.13% 96.19%, 58.58% 93.15%, 50.00% 100.00%, 41.42% 93.15%, 30.87% 96.19%, 25.55% 86.58%, 14.64% 85.36%, 13.42% 74.45%, 3.81% 69.13%, 6.85% 58.58%, 0.00% 50.00%, 6.85% 41.42%, 3.81% 30.87%, 13.42% 25.55%, 14.64% 14.64%, 25.55% 13.42%, 30.87% 3.81%, 41.42% 6.85%); }
.ac-medal[data-kind="completed"] .ac-medal__rim { padding: max(3px, calc(var(--ms) * .09)); }
.ac-medal__rays { position: absolute; left: -14%; top: -14%; width: 128%; height: 128%; z-index: -1; overflow: visible; stroke: var(--mk); stroke-width: 5; stroke-linecap: round; }
.ac-medal__badge { position: absolute; top: -4px; left: -4px; display: grid; place-items: center; box-sizing: border-box; border: 1px solid var(--mk); border-radius: 50%; background: #10142b; }
.ac-medal__badge > svg { display: block; }
.ac-medal__plate { position: absolute; left: 50%; transform: translateX(-50%); bottom: -10px; width: max-content; padding: 0 6px; border: 2px solid #10142b; border-radius: 999px; background: var(--mk); color: #10142b; font-size: 13px; font-weight: 800; line-height: 18px; white-space: nowrap; font-variant-numeric: tabular-nums; }
`;

export const historyCss = `
.ac-mile { padding: 14px; border-radius: 14px; font-weight: 400; font-size: 13px; line-height: 1.35; color: #f6f7ff; background: radial-gradient(130% 90% at 0% 0%, #4a327a, transparent 60%), linear-gradient(135deg, #192c49, #2b2350 70%, #1d1b3c); border: 1px solid #ba9aff88; }
.ac-mile__head { display: flex; align-items: center; gap: 14px; }
.ac-mile__headcopy { min-width: 0; }
.ac-mile__title { color: #dfceff; font-size: 14px; }
.ac-mile__run { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 7px; }
.ac-mile__run > strong { font-size: 40px; font-weight: 800; line-height: 1.1; font-variant-numeric: tabular-nums; }
.ac-mile__run > span { font-size: 16px; font-weight: 700; }
.ac-mile__weeks { display: flex; margin: 14px 0; padding: 0; list-style: none; }
.ac-mile__weeks > li { position: relative; flex: 1; display: grid; justify-items: center; gap: 4px; color: #c4bfd9; font-variant-numeric: tabular-nums; }
.ac-mile__weeks > li + li::before { content: ''; position: absolute; top: calc(12px - 2px); right: calc(50% + 14px); left: calc(-50% + 14px); height: 4px; border-radius: 2px; background: #ffffff26; }
.ac-mile__weeks > li[data-filled] + li[data-filled]::before { background: #bc94ff; }
.ac-mile__weeks > li[data-filled] { color: #fff; }
.ac-mile__weeks > li[data-current] { font-weight: 800; }
.ac-mile__node { display: grid; place-items: center; width: 24px; height: 24px; box-sizing: border-box; border: 2px dashed #c4bfd9; border-radius: 50%; }
.ac-mile__weeks > li[data-filled] .ac-mile__node { border: 2px solid #dfceff; background: #bc94ff; color: #1d1b3c; }
.ac-mile__goal { display: grid; gap: 7px; padding: 10px 12px; border-radius: 10px; background: #0000003d; }
.ac-mile__next { display: grid; gap: 7px; padding: 10px 12px; margin-top: 10px; border-radius: 10px; background: #0000003d; overflow-wrap: anywhere; }
.ac-mile__next strong { display: flex; align-items: center; gap: 7px; font-size: 15px; }
.ac-mile__next strong svg { flex: none; }
.ac-mile__next > div { height: 6px; background: #ffffff2e; border-radius: 6px; overflow: hidden; }
.ac-mile__next > div > div { height: 100%; background: #ffab91; }
.ac-mile__count { font-size: 16px; }
.ac-mile__slots { display: flex; gap: 5px; }
.ac-mile__slots > span { flex: 1; display: grid; place-items: center; height: 28px; box-sizing: border-box; border: 1px dashed #c4bfd9; border-radius: 6px; color: #c4bfd9; }
.ac-mile__slots > span[data-filled] { border: 1px solid #dfceff; background: #bc94ff; }
.ac-mile__foot { display: flex; gap: 8px; margin: 10px 0 0; }
.ac-mile__foot > div { min-width: 0; overflow-wrap: anywhere; flex: 1; display: flex; flex-direction: column-reverse; justify-content: flex-end; padding: 6px 12px; border-radius: 10px; background: #ffffff12; }
.ac-mile__foot dt { color: #d9ccf5; }
.ac-mile__foot dd { margin: 0; font-size: 20px; font-weight: 800; font-variant-numeric: tabular-nums; }
.ac-milerow { display: flex; align-items: flex-start; gap: 14px; padding: 14px 12px 12px; border-radius: 12px; font-weight: 400; font-size: 14px; line-height: 1.35; color: #f0f7ff; border: 1px solid color-mix(in srgb, var(--mk) 38%, transparent); background: linear-gradient(105deg, color-mix(in srgb, var(--mk) 24%, #112739), #112739 62%); }
.ac-milerow:is(:focus-visible, .gpfocus) { outline: 2px solid #fff; outline-offset: 1px; }
.ac-milerow__body { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.ac-milerow__head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 12px; }
.ac-milerow__kind { color: var(--mk); font-weight: 800; }
.ac-milerow time, .ac-milerow__soft { color: #b1cee3; font-size: 13px; }
.ac-milerow__title { font-size: 17px; font-weight: 700; margin-top: 2px; }
.ac-milerow__facts { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 7px; }
.ac-milerow__facts > span { border-radius: 4px; padding: 2px 7px; background: #ffffff15; color: #d8efff; font-size: 13px; font-variant-numeric: tabular-nums; }
`;

export const bannerCss = `
.ac-milebanner { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; width: 100%; min-height: 44px; box-sizing: border-box; padding: 12px 14px; border: 0; border-inline-start: 3px solid #bd9bff; border-radius: 6px; background: linear-gradient(110deg, #302953, #16283b); color: #fff; font-weight: 400; font-size: 13px; line-height: 1.3; text-align: start; cursor: pointer; }
.ac-milebanner:is(:focus-visible, .gpfocus) { outline: 2px solid #fff; outline-offset: -2px; }
.ac-milebanner__title { color: #e1cfff; font-size: 14px; }
.ac-milebanner__item { flex: 1 1 176px; min-width: 0; display: flex; align-items: center; gap: 10px; }
.ac-milebanner__item > span:last-child { min-width: 0; }
.ac-milebanner__over { display: block; overflow-wrap: anywhere; color: var(--mk); }
.ac-milebanner b { display: block; overflow-wrap: anywhere; white-space: normal; font-size: 15px; }
.ac-milebanner > svg { flex: none; margin-inline-start: auto; }
`;
