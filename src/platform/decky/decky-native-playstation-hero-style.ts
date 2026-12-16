const ps3Hero = '[data-ac-native-achievement-hero="ps3"]';
const ps3SetControls = ":is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page)";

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
${ps3Hero} ${ps3SetControls} {
  color: #edf6ff; border: 1px solid #829fbbad; border-radius: .26em;
  background: linear-gradient(162deg, #314c66, #20354b); box-shadow: inset 0 1px #c6dff254;
}
${ps3Hero} .ac-native-hero-set-name > strong { flex: 1 1 10em; min-width: min(100%, 8em); }
${ps3Hero} ${ps3SetControls}:is(.gpfocus, [data-focused="true"], :focus-visible) {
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
${ps3Hero}[data-layout="compact"] { padding: .29em .6em .38em; }
${ps3Hero}[data-layout="compact"] .ac-native-hero-body { margin-block-start: .25em; padding: .37em .51em; gap: .57em; }
${ps3Hero}[data-layout="compact"] .ac-native-hero-art { width: 3em; height: 3em; }
${ps3Hero}[data-layout="compact"] .ac-native-hero-metrics { gap: .23em .65em; }
${ps3Hero}[data-layout="compact"] > .ac-native-hero-latest {
  display: flex; flex-wrap: wrap; align-items: center; gap: .12em .53em;
  margin-block-start: .22em; padding-block: .16em;
}
${ps3Hero}[data-layout="compact"] .ac-native-hero-latest-content { flex: 1 1 12em; margin: 0; gap: .4em; }
${ps3Hero}[data-layout="compact"] .ac-native-hero-latest-content img { width: 1.5em; height: 1.5em; }
${ps3Hero}[data-layout="compact"] .ac-native-hero-latest-content > div {
  display: flex; flex: 1; align-items: baseline; gap: .49em; min-width: 0;
}
${ps3Hero}[data-layout="compact"] .ac-native-hero-latest-content br { display: none; }
${ps3Hero}[data-layout="compact"] .ac-native-hero-latest-content strong {
  flex: 0 1 auto; min-width: 0; font-size: .86em;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
${ps3Hero}[data-layout="compact"] .ac-native-hero-latest-content time { flex: none; white-space: nowrap; }
[data-ac-native-achievement-hero="ps4"] {
  --ac-hero-radius: .38em;
  --ac-hero-edge: #77bdffb3;
  --ac-hero-shadow: inset 0 1px #e3f4ff9c, inset 0 0 0 1px #a9deff29, 0 4px 17px #062557a0;
  --ac-hero-glass: linear-gradient(108deg, #0b2654, #103b79 52%, #1758ab 89%, #1757a8);
  --ac-hero-reflection:
    radial-gradient(ellipse 55% 8% at 66% 0%, #e1f3ffd1, #a4d8ff64 44%, transparent),
    linear-gradient(132deg, transparent 62%, #75bdff33 62.15%, #2676d742 77%, #95d5ff64 77.3%, transparent 90%),
    linear-gradient(151deg, transparent 62%, #388ced3e 62.3%, #65b9ff24 81%, #72bdff54 81.2%, transparent 93%),
    radial-gradient(ellipse 55% 130% at 84% -22%, #6bb9ff58, transparent 87%),
    linear-gradient(180deg, #a3d8ff15, transparent 66%, #07183e70);
}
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
${ps3Hero} :is(.ac-native-hero-latest-label, .ac-native-hero-latest time, .ac-native-hero-sets-count) {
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
