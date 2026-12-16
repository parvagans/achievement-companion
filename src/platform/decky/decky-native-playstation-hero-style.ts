const ps3Hero = '[data-ac-native-achievement-hero="ps3"]';
const ps4Hero = '[data-ac-native-achievement-hero="ps4"]';
const compactTrophyHero = `:is(${ps3Hero}, ${ps4Hero})[data-layout="compact"]`;
const trophySetControls = ":is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page)";

export const NATIVE_PLAYSTATION_HERO_STYLE = `
${ps3Hero} {
  --ac-ps3-focus: #d2e8ff;
  --ac-hero-edge: #869fbea8;
  --ac-hero-radius: .62em;
  --ac-hero-soft: #d4e5f4;
  --ac-hero-shadow: inset 0 1px #eaf5ff87, inset 0 -2px #0712209c, 0 4px 12px #03081783;
  --ac-hero-glass: linear-gradient(163deg, #2b4560, #172b42 43%, #111e30 78%, #13233a);
  --ac-hero-reflection:
    radial-gradient(ellipse 57% 8% at 43% 0%, #eaf5ff93, #b4cde84d 51%, transparent),
    radial-gradient(ellipse 105% 205% at 15% 218%, transparent 84%, #94b9d847 92%, #cfe8ff76 94%, #47739e35 96%, transparent 100%),
    radial-gradient(ellipse 113% 243% at 15% 238%, transparent 89%, #42688f58 93%, #9bbad153 95%, transparent 98%),
    linear-gradient(121deg, #e1f0ff17, transparent 38%, #9fc2de20 72%, transparent);
  --ac-hero-track: #0c1928;
  --ac-hero-fill: linear-gradient(180deg, #c6e8ff, #8cc4eb 51%, #6ca9da);
  --ac-hero-fill-highlight: inset 0 1px #f4fbffc2;
  color: #f0f7ff;
}
${ps3Hero} .ac-native-hero-brand { padding-block-end: .22em; border-bottom-color: #9abbda76; }
${ps3Hero} .ac-native-hero-wordmark img { width: 5.2em; }
${ps3Hero} .ac-native-hero-count {
  padding: .13em .46em; border: 1px solid #799ab690; border-radius: .33em;
  background: linear-gradient(167deg, #314c65, #1d334a); box-shadow: inset 0 1px #c2dcf24a;
}
${ps3Hero} .ac-native-hero-body {
  gap: .71em; padding: .47em .61em;
  border: 1px solid #7894b47d; border-radius: .36em;
  background: linear-gradient(157deg, #263c526e, #112239ba 66%, #1b2d42a0);
  box-shadow: inset 0 2px 6px #09172698, 0 1px #b1cfe04f;
}
${ps3Hero} .ac-native-hero-art {
  border: 1px solid #9fbdda; border-radius: .24em; box-sizing: border-box;
  box-shadow: 0 0 0 1px #122235, 0 2px 5px #071321a6;
}
${ps3Hero} .ac-native-hero-title { font-weight: 720; text-shadow: 0 1px #0e1b2b; }
${ps3Hero} .ac-native-hero-progress > span { color: #e0efff; }
${ps3Hero} .ac-native-hero-progress > :is(progress, .ac-native-hero-progress-track) {
  block-size: .41em; border-radius: .2em;
  box-shadow: inset 0 1px 3px #070d18, 0 1px #abcbe967, 0 0 .24em #7fb4e639;
}
${ps3Hero} ${trophySetControls} {
  color: #edf6ff; border: 1px solid #829fbbad; border-radius: .26em;
  background: linear-gradient(162deg, #314c66, #20354b); box-shadow: inset 0 1px #c6dff254;
}
${ps3Hero} .ac-native-hero-set-name > strong { flex: 1 1 10em; min-width: min(100%, 8em); }
${ps3Hero} ${trophySetControls}:is(.gpfocus, [data-focused="true"], :focus-visible) {
  background: linear-gradient(163deg, #466583, #2a4562);
  outline: 2px solid var(--ac-ps3-focus); outline-offset: -2px;
  box-shadow: inset 0 1px #f0f8ff, 0 0 6px #a4caee62;
}
${ps3Hero} .ac-native-hero-latest {
  box-sizing: border-box; flex: 0 1 32%; padding: .34em .5em;
  border: 1px solid #8ca8c899; border-radius: .28em;
  background: linear-gradient(161deg, #2b445d, #1d3046); box-shadow: inset 0 1px #c9e6fb32;
}
${ps3Hero} .ac-native-hero-latest-content { min-width: 0; }
${ps3Hero} .ac-native-hero-latest-content img { flex: none; border-radius: .15em; }
${compactTrophyHero} { padding: .29em .6em .38em; }
${compactTrophyHero} .ac-native-hero-body { margin-block-start: .25em; padding: .37em .51em; gap: .57em; }
${compactTrophyHero} .ac-native-hero-art { width: 3em; height: 3em; }
${compactTrophyHero} .ac-native-hero-metrics { gap: .23em .65em; }
${compactTrophyHero} > .ac-native-hero-latest {
  display: flex; flex-wrap: wrap; align-items: center; gap: .12em .53em;
  margin-block-start: .22em; padding-block: .16em;
}
${compactTrophyHero} .ac-native-hero-latest-content { flex: 1 1 12em; margin: 0; gap: .4em; }
${compactTrophyHero} .ac-native-hero-latest-content img { width: 1.5em; height: 1.5em; }
${compactTrophyHero} .ac-native-hero-latest-content > div {
  display: flex; flex: 1; align-items: baseline; gap: .49em; min-width: 0;
}
${compactTrophyHero} .ac-native-hero-latest-content br { display: none; }
${compactTrophyHero} .ac-native-hero-latest-content strong {
  flex: 0 1 auto; min-width: 0; font-size: .86em;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
${compactTrophyHero} .ac-native-hero-latest-content time { flex: none; white-space: nowrap; }
${ps4Hero} {
  --ac-ps4-focus: #b5e3ff;
  --ac-hero-radius: .27em;
  --ac-hero-edge: #79baffb5;
  --ac-hero-soft: #d8ebff;
  --ac-hero-shadow: inset 0 1px #d5eeff9c, inset 0 -2px #09244f83, 0 4px 13px #061a438c;
  --ac-hero-glass: linear-gradient(112deg, #102d61, #123977 51%, #174e97 82%, #1762b8);
  --ac-hero-reflection:
    linear-gradient(140deg, transparent 51%, #2d7cd146 51.2% 63%, #8ecdf56b 63.2%, transparent 63.4%),
    linear-gradient(150deg, transparent 61%, #357fd75e 61.2% 74%, #73b9ff7d 74.2%, transparent 74.4%),
    linear-gradient(134deg, transparent 69%, #73b9ff22 69.2% 82%, #8acbff5a 82.3%, transparent 82.5%),
    linear-gradient(180deg, #a3d8ff25, transparent 40%, #07183e59);
  --ac-hero-track: #0a214a;
  --ac-hero-fill: linear-gradient(180deg, #bce7ff, #76c2fb 48%, #428fdf);
  --ac-hero-fill-highlight: inset 0 1px #e1f8ffc2;
  color: #f1f8ff;
}
${ps4Hero} .ac-native-hero-brand { padding-block-end: .22em; border-bottom-color: #9bc9ff83; }
${ps4Hero} .ac-native-hero-wordmark img { width: 5.2em; }
${ps4Hero} .ac-native-hero-count {
  padding: .13em .46em; border: 1px solid #85baff9c; border-radius: .21em;
  background: linear-gradient(154deg, #285091, #16376d); box-shadow: inset 0 1px #d3ebff57;
}
${ps4Hero} .ac-native-hero-body {
  gap: .71em; padding: .47em .61em;
  border: 1px solid #6ea8ef8f; border-radius: .23em;
  background: linear-gradient(127deg, #122b56e8 0%, #102954e3 55%, #1c437ab5 84%, #295e9d8c);
  box-shadow: inset 0 2px 6px #081c4090, 0 1px #adceff51;
}
${ps4Hero} .ac-native-hero-art {
  border: 1px solid #8cc4fc; border-radius: .18em; box-sizing: border-box;
  box-shadow: 0 0 0 1px #0e2551, 0 2px 5px #071a37a6;
}
${ps4Hero} .ac-native-hero-title { font-weight: 720; text-shadow: 0 1px #0b2145; }
${ps4Hero} .ac-native-hero-progress > span { color: #e4f2ff; }
${ps4Hero} .ac-native-hero-progress > :is(progress, .ac-native-hero-progress-track) {
  block-size: .41em; border-radius: .13em;
  box-shadow: inset 0 1px 3px #081735, 0 1px #a4ccff67, 0 0 .24em #77b5f744;
}
${ps4Hero} ${trophySetControls} {
  color: #f1f8ff; border: 1px solid #79a8edb5; border-radius: .2em;
  background: linear-gradient(156deg, #1e4785, #13315e); box-shadow: inset 0 1px #c5e0ff51;
}
${ps4Hero} .ac-native-hero-set-name > strong { flex: 1 1 10em; min-width: min(100%, 8em); }
${ps4Hero} ${trophySetControls}:is(.gpfocus, [data-focused="true"], :focus-visible) {
  background: linear-gradient(159deg, #1e5591, #123761);
  outline: 2px solid var(--ac-ps4-focus); outline-offset: -2px;
  box-shadow: inset 0 1px #effaff, 0 0 6px #8ac8ff70;
}
${ps4Hero} .ac-native-hero-latest {
  box-sizing: border-box; flex: 0 1 32%; padding: .34em .5em;
  border: 1px solid #89b7f195; border-radius: .22em;
  background: linear-gradient(137deg, #214b83, #153864 75%, #20467a); box-shadow: inset 0 1px #b8deff3d;
}
${ps4Hero} .ac-native-hero-latest-content { min-width: 0; }
${ps4Hero} .ac-native-hero-latest-content img { flex: none; border-radius: .15em; }
[data-ac-native-achievement-hero="ps5"] {
  --ac-hero-edge: #a7b9d5a6;
  --ac-hero-radius: .55em;
  --ac-hero-shadow: inset 0 1px #f4f7ffb8, inset 0 -1px #649dff9c, 0 4px 14px #0009;
  --ac-hero-glass: linear-gradient(114deg, #282f3e 0%, #141821 42%, #11141d 65%, #172643);
  --ac-hero-reflection:
    radial-gradient(ellipse 62% 9% at 30% 0%, #f2f7ffc2, #c0d8ff43 58%, transparent),
    radial-gradient(ellipse 65% 160% at 104% 194%, #3b78d966 65%, #639cff86 73%, #b1d6ffa3 74%, #477ad045 76%, transparent 83%),
    radial-gradient(ellipse 64% 130% at 105% -83%, #cbdcff35 60%, #9abff75c 78%, transparent 82%),
    radial-gradient(ellipse 48% 58% at 82% 119%, #4385ff72, transparent),
    linear-gradient(158deg, #dce9ff24, transparent 33% 78%, #305db947);
}
[data-ac-native-achievement-hero="ps5"] .ac-native-hero-wordmark img { width: 5.85em; }
[data-ac-native-achievement-hero="ps5"] .ac-native-hero-art { border-radius: .34em; }
[data-ac-native-achievement-hero="ps5"] .ac-native-hero-latest { border-inline-start-color: #b6c8df45; }
:is(${ps3Hero}, ${ps4Hero}) :is(.ac-native-hero-latest-label, .ac-native-hero-latest time, .ac-native-hero-sets-count) {
  color: var(--ac-hero-soft);
}
.ac-playstation-hero-grades {
  display: flex; flex-wrap: wrap; align-items: center; gap: .16em .78em;
  padding: 0; margin: 0; list-style: none;
}
.ac-playstation-hero-grades > li {
  display: inline-flex; align-items: center; gap: .28em; font-variant-numeric: tabular-nums;
}
.ac-playstation-hero-grades img { width: 1.12em; height: 1.12em; }
.ac-playstation-hero-grades > [data-platinum-earned] {
  color: #e6f7ff; font-weight: 650; border-radius: .24em; background: #64b7ff29; padding-inline: .33em;
}
[data-ac-native-achievement-hero][data-layout="expanded"] .ac-playstation-hero-grades { column-gap: 1.12em; }
`;
