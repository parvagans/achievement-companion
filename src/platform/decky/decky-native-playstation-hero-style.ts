const ps3Hero = '[data-ac-native-achievement-hero="ps3"]';
const ps4Hero = '[data-ac-native-achievement-hero="ps4"]';
const ps5Hero = '[data-ac-native-achievement-hero="ps5"]';
const trophyHero = `:is(${ps3Hero}, ${ps4Hero}, ${ps5Hero})`;
const compactTrophyHero = `${trophyHero}[data-layout="compact"]`;
const trophySetControls = ":is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page)";

export const NATIVE_PLAYSTATION_HERO_STYLE = `
${ps3Hero} {
  --ac-ps3-focus: #f3fcff;
  --ac-hero-edge: #b9dfff99;
  --ac-hero-radius: .42em;
  --ac-hero-soft: #d4e5f4;
  --ac-hero-shadow: inset 0 1px #eaf5ff87, inset 0 -2px #0712209c, 0 4px 12px #03081783;
  --ac-hero-glass: radial-gradient(ellipse at 68% 0%, #2982b68c, transparent 56%),
    linear-gradient(168deg, #183d67, #071934 57%, #061126 84%, #10365b);
  --ac-hero-reflection:
    radial-gradient(ellipse 57% 8% at 43% 0%, #eaf5ff93, #b4cde84d 51%, transparent),
    radial-gradient(ellipse 105% 205% at 15% 218%, transparent 84%, #94b9d847 92%, #cfe8ff76 94%, #47739e35 96%, transparent 100%),
    radial-gradient(ellipse 113% 243% at 15% 238%, transparent 89%, #42688f58 93%, #9bbad153 95%, transparent 98%),
    linear-gradient(121deg, #e1f0ff17, transparent 38%, #9fc2de20 72%, transparent);
  --ac-hero-track: linear-gradient(#020a18, #173655);
  --ac-hero-fill: linear-gradient(90deg, #559fe9, #77e2ff 76%, #f1ffff);
  --ac-hero-fill-highlight: inset 0 1px #f4fbffc2;
  color: #f0f7ff;
}
${ps3Hero} .ac-native-hero-brand { padding-block-end: .22em; border-bottom-color: #9abbda76; }
${ps3Hero} .ac-native-hero-wordmark img { width: 5.2em; }
${ps3Hero} .ac-native-hero-count {
  padding: .13em .46em; border: 1px solid #799ab690; border-radius: .33em;
  background: linear-gradient(167deg, #395979, #112943); box-shadow: inset 0 1px #c2dcf24a;
}
${ps3Hero} .ac-native-hero-body {
  gap: .71em; padding: .47em .61em;
  border: 1px solid #9abde136; border-radius: .36em;
  background: linear-gradient(157deg, #08192e42, #03122999 66%, #08244588);
  box-shadow: inset 0 2px 6px #09172698, 0 1px #b1cfe04f;
}
${ps3Hero} .ac-native-hero-art {
  border: 1px solid #9fbdda; border-radius: .24em; box-sizing: border-box;
  box-shadow: 0 0 0 1px #122235, 0 2px 5px #071321a6;
}
${ps3Hero} .ac-native-hero-title { font-weight: 550; letter-spacing: .015em; text-shadow: 0 1px 3px #010817, 0 0 .6em #96dcff45; }
${ps3Hero} .ac-native-hero-progress > span { color: #e0efff; }
${ps3Hero} .ac-native-hero-progress > :is(progress, .ac-native-hero-progress-track) {
  block-size: .5em; border-radius: .2em;
  box-shadow: inset 0 1px 3px #070d18, 0 1px #abcbe967, 0 0 .24em #7fb4e639;
}
${ps3Hero} ${trophySetControls} {
  color: #edf6ff; border: 1px solid #829fbbad; border-radius: .26em;
  background: linear-gradient(162deg, #244971, #091c36); box-shadow: inset 0 1px #c6dff254;
}
${ps3Hero} .ac-native-hero-set-name > strong { flex: 1 1 10em; min-width: min(100%, 8em); }
${ps3Hero} ${trophySetControls}:is(.gpfocus, [data-focused="true"], :focus-visible) {
  background: linear-gradient(163deg, #347ea5, #133961);
  outline: 2px solid var(--ac-ps3-focus); outline-offset: -2px;
  box-shadow: inset 0 1px #f0f8ff, 0 0 6px #a4caee62;
}
${ps3Hero} .ac-native-hero-latest {
  box-sizing: border-box; flex: 0 1 32%; padding: .34em .5em;
  border: 1px solid #8ca8c899; border-radius: .28em;
  background: linear-gradient(161deg, #234f72e8, #07162ee6); box-shadow: inset 0 1px #c9e6fb32;
}
${ps3Hero} .ac-playstation-hero-grades > li {
  font-variant-numeric: tabular-nums;
  text-shadow: 0 1px 3px #000;
}
${ps3Hero} .ac-playstation-hero-grades > [data-platinum-earned] {
  color: #edfdff;
  border-radius: 1em;
  background: linear-gradient(110deg, transparent 30%, #80b4ff55 43%, #e4ffff99 49%, #91fff955 56%, transparent 70%) center / 300% 100%, #194069;
  box-shadow: 0 0 0 1px #bdefff, 0 0 .65em #71d5ff94;
}
${ps3Hero}:has([data-platinum-earned]) {
  --ac-hero-edge: #b7eeff;
  --ac-hero-fill: linear-gradient(100deg, #a4acff, #7fe6ff 42%, #f4ffff 70%, #9edfff);
}
@media (prefers-reduced-motion: no-preference) {
  ${ps3Hero} .ac-playstation-hero-grades > [data-platinum-earned] {
    animation: ac-ps3-platinum 8s ease-in-out infinite;
  }
}
@keyframes ac-ps3-platinum {
  0%, 68% { background-position: 100% 0; }
  100% { background-position: 0 0; }
}
${ps3Hero} .ac-native-hero-latest-content { min-width: 0; }
${ps3Hero} .ac-native-hero-latest-content img { flex: none; border-radius: .15em; }
${compactTrophyHero} { padding: .29em .6em .38em; }
${compactTrophyHero} .ac-native-hero-body { margin-block-start: .25em; padding: .37em .51em; gap: .57em; }
${compactTrophyHero} .ac-native-hero-art { width: 3em; height: 3em; }
${compactTrophyHero} .ac-native-hero-metrics { gap: .23em .65em; }
${ps4Hero} {
  --ac-ps4-focus: #f4fcff;
  --ac-hero-radius: .27em;
  --ac-hero-edge: #8ed8ffd4;
  --ac-hero-soft: #d8ebff;
  --ac-hero-shadow: inset 0 1px #d5eeff9c, inset 0 -2px #09244f83, 0 4px 13px #061a438c;
  --ac-hero-glass: linear-gradient(112deg, #031d60, #0042a4 51%, #006fd5 82%, #0288de);
  --ac-hero-reflection:
    radial-gradient(ellipse 75% 180% at 75% 199%, transparent 82%, #40daff44 90%, #d2faff88 91%, transparent 92%),
    linear-gradient(150deg, transparent 61%, #357fd75e 61.2% 74%, #73b9ff7d 74.2%, transparent 74.4%),
    linear-gradient(134deg, transparent 69%, #73b9ff22 69.2% 82%, #8acbff5a 82.3%, transparent 82.5%),
    linear-gradient(180deg, #a3d8ff25, transparent 40%, #07183e59);
  --ac-hero-track: #02123d;
  --ac-hero-fill: linear-gradient(90deg, #268fff, #51dfff 72%, #d6ffff);
  --ac-hero-fill-highlight: inset 0 1px #e1f8ffc2;
  color: #f1f8ff;
}
${ps4Hero} .ac-native-hero-brand { padding-block-end: .22em; border-bottom-color: #9bc9ff83; }
${ps4Hero} .ac-native-hero-wordmark img { width: 5.2em; }
${ps4Hero} .ac-native-hero-count {
  padding: .13em .46em; border: 1px solid #85baff9c; border-radius: .21em;
  background: linear-gradient(154deg, #0057ad, #03266f); box-shadow: inset 0 1px #d3ebff57;
}
${ps4Hero} .ac-native-hero-body {
  gap: .71em; padding: .47em .61em;
  border: 1px solid #6ea8ef8f; border-radius: .23em;
  background: linear-gradient(127deg, #021844e8 0%, #022861d9 55%, #06458b99 84%, #186bb877);
  box-shadow: inset 0 2px 6px #081c4090, 0 1px #adceff51;
}
${ps4Hero} .ac-native-hero-art {
  border: 1px solid #8cc4fc; border-radius: .18em; box-sizing: border-box;
  box-shadow: 0 0 0 1px #0e2551, 0 2px 5px #071a37a6;
}
${ps4Hero} .ac-native-hero-title { font-weight: 560; letter-spacing: .01em; text-shadow: 0 1px 3px #001233; }
${ps4Hero} .ac-native-hero-progress > span { color: #e4f2ff; }
${ps4Hero} .ac-native-hero-progress > :is(progress, .ac-native-hero-progress-track) {
  block-size: .49em; border-radius: .06em;
  box-shadow: inset 0 1px 3px #081735, 0 1px #a4ccff67, 0 0 .24em #39ccff99;
}
${ps4Hero} ${trophySetControls} {
  color: #f1f8ff; border: 1px solid #79a8edb5; border-radius: .2em;
  background: linear-gradient(156deg, #064da9, #062573); box-shadow: inset 0 1px #c5e0ff51;
}
${ps4Hero} .ac-native-hero-set-name > strong { flex: 1 1 10em; min-width: min(100%, 8em); }
${ps4Hero} ${trophySetControls}:is(.gpfocus, [data-focused="true"], :focus-visible) {
  background: linear-gradient(159deg, #0070cf, #053b9e);
  outline: 2px solid var(--ac-ps4-focus); outline-offset: -2px;
  box-shadow: inset 0 1px #effaff, 0 0 6px #8ac8ff70;
}
${ps4Hero} .ac-native-hero-latest {
  box-sizing: border-box; flex: 0 1 32%; padding: .34em .5em;
  border: 1px solid #89b7f195; border-radius: .22em;
  background: linear-gradient(137deg, #064a9ed9, #032162e6 75%, #053989df); box-shadow: inset 0 1px #b8deff3d;
}
${ps4Hero} .ac-playstation-hero-grades > li {
  text-shadow: 0 1px 3px #00133f;
}
${ps4Hero} .ac-playstation-hero-grades > [data-platinum-earned] {
  border-radius: .16em;
  color: #fff;
  background: linear-gradient(118deg, #1852ac 20%, #8defff66 45%, #d9fbff99 48%, #3979de80 52%, #152b7a);
  box-shadow: inset 0 0 0 1px #ccfaff, 0 0 .58em #56cfff;
}
${ps4Hero}:has(.ac-playstation-hero-grades > [data-platinum-earned]) {
  --ac-hero-edge: #d3faff;
  --ac-hero-fill: linear-gradient(105deg, #73cfff, #e6fbff 42%, #96aaff 65%, #d1feff);
}
${ps4Hero} .ac-native-hero-latest-content { min-width: 0; }
${ps4Hero} .ac-native-hero-latest-content img { flex: none; border-radius: .15em; }
${ps5Hero} {
  --ac-ps5-focus: #ffffff;
  --ac-hero-edge: #e5efffc4;
  --ac-hero-radius: .78em;
  --ac-hero-soft: #dfeaff;
  --ac-hero-shadow: inset 0 1px #f5f9ffd1, inset 0 -1px #74b0ff99, 0 4px 13px #06090cb8;
  --ac-hero-glass: radial-gradient(ellipse at 86% 125%, #277aff73, transparent 53%),
    linear-gradient(116deg, #363943, #151823 42%, #080c18 70%, #21314c);
  --ac-hero-reflection:
    radial-gradient(ellipse 58% 10% at 37% 0%, #f0f7ffd1, #ccdcf366 63%, transparent),
    radial-gradient(ellipse 69% 142% at 108% -104%, #e0ecf96e 70%, #d2e7ff59 74%, #a7c7e688 76%, transparent 79%),
    radial-gradient(ellipse 57% 136% at 104% 195%, #498fef43 62%, #70aefa4f 73%, #c2e6ffa0 74%, #659fe932 76%, transparent 82%),
    linear-gradient(163deg, #e0efff17, transparent 29% 78%, #3d74bb4d);
  --ac-hero-track: #030611;
  --ac-hero-fill: linear-gradient(90deg, #3180ff, #76caff 65%, #f5feff);
  --ac-hero-fill-highlight: inset 0 1px #f5fbffd1;
  color: #f6f7fb;
}
${ps5Hero} .ac-native-hero-brand { padding-block-end: .22em; border-bottom-color: #bdd2e66e; }
${ps5Hero} .ac-native-hero-wordmark img { width: 5.85em; }
${ps5Hero} .ac-native-hero-count {
  padding: .13em .46em; border: 1px solid #9bb9d889; border-radius: .39em;
  background: linear-gradient(152deg, #343c4d, #121620); box-shadow: inset 0 1px #e6f4ff4e;
}
${ps5Hero} .ac-native-hero-body {
  gap: .71em; padding: .47em .61em;
  border: 1px solid #c5dcff42; border-radius: .46em;
  background: linear-gradient(155deg, #080d1a96 0%, #060914bd 55%, #0c193a78 91%);
  box-shadow: inset 0 2px 6px #0e162292, 0 1px #c2d8ec52;
}
${ps5Hero} .ac-native-hero-art {
  border: 1px solid #b2cced; border-radius: .34em; box-sizing: border-box;
  box-shadow: 0 0 0 1px #162134, 0 2px 5px #0c1523a8;
}
${ps5Hero} .ac-native-hero-title { font-weight: 560; letter-spacing: -.012em; text-shadow: 0 1px 4px #010410; }
${ps5Hero} .ac-native-hero-progress > span { color: #e5f0ff; }
${ps5Hero} .ac-native-hero-progress > :is(progress, .ac-native-hero-progress-track) {
  block-size: .46em; border-radius: 1em;
  box-shadow: inset 0 1px 3px #0a101d, 0 1px #b4cfed78, 0 0 .24em #409aff88;
}
${ps5Hero} ${trophySetControls} {
  color: #f2f7ff; border: 1px solid #98b3d2a6; border-radius: .33em;
  background: linear-gradient(156deg, #323949, #101623); box-shadow: inset 0 1px #dcecff50;
}
${ps5Hero} .ac-native-hero-set-name > strong { flex: 1 1 10em; min-width: min(100%, 8em); }
${ps5Hero} ${trophySetControls}:is(.gpfocus, [data-focused="true"], :focus-visible) {
  background: linear-gradient(157deg, #275899, #122d55);
  outline: 2px solid var(--ac-ps5-focus); outline-offset: -2px;
  box-shadow: inset 0 1px #f4faff, 0 0 7px #70aefa8c;
}
${ps5Hero} .ac-native-hero-latest {
  box-sizing: border-box; flex: 0 1 32%; padding: .34em .5em;
  border: 1px solid #a3bdd79c; border-radius: .34em;
  background: linear-gradient(148deg, #394963ab, #121d33d4 74%, #163b72dd); box-shadow: inset 0 1px #e0efff3d;
}
${ps5Hero} .ac-playstation-hero-grades > li {
  font-variant-numeric: tabular-nums;
  text-shadow: 0 1px 3px #010515;
}
${ps5Hero} .ac-playstation-hero-grades img {
  filter: drop-shadow(0 1px 2px #0009);
}
${ps5Hero} .ac-playstation-hero-grades > [data-platinum-earned] {
  color: #0c1831;
  text-shadow: none;
  border-radius: 1em;
  background: linear-gradient(116deg, #c2d5ff, #f8fcff 32%, #c6f7ff 55%, #dcd7ff 83%, #fff);
  box-shadow: inset 0 0 0 1px #fff, 0 0 .65em #82caff85;
}
${ps5Hero}:has(.ac-playstation-hero-grades > [data-platinum-earned]) {
  --ac-hero-edge: #d3efff;
  --ac-hero-fill: linear-gradient(110deg, #7aafff, #cefcff 39%, #fff 60%, #c6baff 89%, #adf8ff);
}
${ps5Hero} .ac-native-hero-latest-content { min-width: 0; }
${ps5Hero} .ac-native-hero-latest-content img { flex: none; border-radius: .17em; }
${trophyHero} :is(.ac-native-hero-latest-label, .ac-native-hero-latest time, .ac-native-hero-sets-count) {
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
