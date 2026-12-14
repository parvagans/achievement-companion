export const NATIVE_PLAYSTATION_HERO_STYLE = `
[data-ac-native-achievement-hero="ps3"] {
  --ac-hero-edge: #8ca9c88c;
  --ac-hero-soft: #dbe7f5;
  --ac-hero-shadow: inset 0 1px #e6f4ff72, inset 0 0 0 1px #e3f2ff16, 0 5px 16px #03081767;
  --ac-hero-glass: linear-gradient(175deg, #263d57, #142a42 28%, #101e32 63%, #0b1728);
  --ac-hero-reflection:
    radial-gradient(ellipse 52% 7% at 36% 0%, #f0f6ffb5, #b4cde85c 45%, transparent),
    radial-gradient(ellipse 100% 232% at 65% -160%, transparent 90%, #d2e7fb24 95%, #8ab3dc2e 97%, transparent 100%),
    radial-gradient(ellipse 104% 208% at -8% 213%, transparent 85%, #7098c032 92%, #b4d2ec56 94%, #40658b31 95%, transparent 98%),
    radial-gradient(ellipse 107% 230% at 24% 234%, transparent 88%, #294d7047 92%, #98b8d043 95%, transparent 99%),
    linear-gradient(119deg, #e1f0ff16, transparent 37%, #90b1d220 70%, transparent);
}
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
[data-ac-native-achievement-hero="ps3"] :is(.ac-native-hero-latest-label, .ac-native-hero-latest time, .ac-native-hero-sets-count) {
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
