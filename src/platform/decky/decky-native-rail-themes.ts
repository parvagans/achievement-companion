// Shared by the My Achievements hero and the native Your Stuff rail.
export const achievementMeter = {
  xboxNetwork: `--ac-hero-track: #040c0a;
  --ac-hero-fill: linear-gradient(90deg, #0ab04a, #5ee374 68%, #aaffb0);
  --ac-hero-fill-highlight: inset 0 1px #edfff0a6;`,
  gog: `--ac-hero-track: #120b20;
  --ac-hero-fill: linear-gradient(90deg, #9654fa, #d499ff 76%, #f5dcff);
  --ac-hero-fill-highlight: inset 0 1px #f8e4ff91;`,
  steam: `--ac-hero-track: #0c141b;
  --ac-hero-fill: linear-gradient(90deg, #1685cc, #55c8fa 78%, #a4efff);
  --ac-hero-fill-highlight: inset 0 1px #cfedff52;`,
  genesis: `--ac-hero-track: #090a0e;
  --ac-hero-fill: linear-gradient(#ffb49a, #ff4654 37%, #c6203d);
  --ac-hero-fill-highlight: inset 0 1px #fff6;`,
  psp: `--ac-hero-track: #061225;
  --ac-hero-fill: linear-gradient(#e9ffff, #6cdfff 47%, #218ade);`,
  nds: `--ac-hero-track: #071523;
  --ac-hero-fill: linear-gradient(#9ff3ff, #4ac9f5 55%, #249acd);`,
  ps1: `--ac-hero-track: #080f2b;
  --ac-hero-fill: linear-gradient(180deg, #e2ffff, #63e4f9 45%, #368fdb);
  --ac-hero-fill-highlight: inset 0 1px #e3fff199;`,
  nes: `--ac-hero-track: #08090b;
  --ac-hero-fill: linear-gradient(180deg, #ff9c81 0 20%, #fb4139 21% 73%, #b3121f 74%);
  --ac-hero-fill-highlight: inset 0 1px #ffe2d9a1;`,
  gb: `--ac-hero-track: #879d50;
  --ac-hero-fill: linear-gradient(#21391b, #132d19);`,
  wii: `--ac-hero-track: #b6c8cf;
  --ac-hero-fill: linear-gradient(#84ebff, #15b9ec 46%, #009cd9 52%, #20bdea);
  --ac-hero-fill-highlight: inset 0 1px #fff9;`,
  gbc: `--ac-hero-track: #080e19;
  --ac-hero-fill: linear-gradient(#abffe0, #57e4c0 52%, #31bfae);
  --ac-hero-fill-highlight: inset 0 1px #effff9;`,
  dreamcast: `--ac-hero-track: #0c253e;
  --ac-hero-fill: linear-gradient(#ffbd81, #ff712c 45%, #ed5119);
  --ac-hero-fill-highlight: inset 0 1px #fff8;`,
  snes: `--ac-hero-track: #121026;
  --ac-hero-fill: linear-gradient(180deg, #e8dcff, #b99afd 52%, #8e65dc);
  --ac-hero-fill-highlight: inset 0 1px #f5e6ff99;`,
  gba: `--ac-hero-track: #051312;
  --ac-hero-fill: linear-gradient(180deg, #dfffaa 0 24%, #a6e673 25% 78%, #68b44f 79%);
  --ac-hero-fill-highlight: inset 0 1px #edfcd78a;`,
  gamecube: `--ac-hero-track: #090820;
  --ac-hero-fill: linear-gradient(180deg, #e3d4ff74, transparent 46%, #4131813d),
    linear-gradient(90deg, #6556da, #ae8aff 62%, #e1dcff);
  --ac-hero-fill-highlight: inset 0 1px #efe4ffbf;`,
  blades: `--ac-hero-track: linear-gradient(#131e16, #26382b 78%, #31412e);
  --ac-hero-fill:
    linear-gradient(90deg, transparent calc(100% - 1px), #f5ffcbbd 100%),
    linear-gradient(180deg, #f6ffc888, transparent 54%),
    linear-gradient(90deg, #529600, #88cc08 63%, #d6ff54);
  --ac-hero-fill-highlight: inset 0 1px #eff5c8bd;`,
  n64: `--ac-hero-track: #121618;
  --ac-hero-fill: linear-gradient(180deg, #adf598, #60c477 46%, #379e58);
  --ac-hero-fill-highlight: inset 0 1px #d1ffb85c;
  --ac-n64-meter-ticks: repeating-linear-gradient(90deg, transparent 0 calc(10% - 1px), #101b20a8 calc(10% - 1px) 10%);`,
  ps2: `--ac-hero-track: #030613;
  --ac-hero-fill: linear-gradient(90deg, #5545ed, #337dff 55%, #66e4ff 95%, #d7fdff);
  --ac-hero-fill-highlight: inset 0 1px #dce5ffad;`,
  ps3: `--ac-hero-track: linear-gradient(#020a18, #173655);
  --ac-hero-fill: linear-gradient(90deg, #559fe9, #77e2ff 76%, #f1ffff);
  --ac-hero-fill-highlight: inset 0 1px #f4fbffc2;`,
  ps4: `--ac-hero-track: #02123d;
  --ac-hero-fill: linear-gradient(90deg, #268fff, #51dfff 72%, #d6ffff);
  --ac-hero-fill-highlight: inset 0 1px #e1f8ffc2;`,
  ps5: `--ac-hero-track: #030611;
  --ac-hero-fill: linear-gradient(90deg, #3180ff, #76caff 65%, #f5feff);
  --ac-hero-fill-highlight: inset 0 1px #f5fbffd1;`,
} as const;

export const achievementFocus = {
  xboxNetwork: `--ac-row-radius: .42em;
  --ac-row-glass: #212a24;
  --ac-row-surface: linear-gradient(110deg, #07592f, #103f2b 52%, #075d42);
  --ac-row-edge: inset 0 0 0 2px #a7ffae, inset 5px 0 #53ed7f;
  --ac-row-reflection: none;`,
  gog: `--ac-row-radius: .5em;
  --ac-row-glass: #2b1d3d;
  --ac-row-soft: #e3d6f7;
  --ac-row-surface: linear-gradient(108deg, #57328a, #342052 52%, #493071);
  --ac-row-edge: inset 0 0 0 2px #f3e5ff, inset 5px 0 #c186ff;
  --ac-row-reflection: radial-gradient(ellipse at 86% 125%, #b17bff45, transparent 50%);`,
  steam: `--ac-row-radius: 6px;
  --ac-row-glass: #263745;
  --ac-row-surface: linear-gradient(110deg, #17547a, #1d394e 58%, #244a61);
  --ac-row-edge: inset 0 0 0 2px #bdeaff, inset .32em 0 #66c7ff;
  --ac-row-reflection: linear-gradient(172deg, #afd9f31c, transparent 56%);`,
  genesis: `--ac-row-radius: .32rem;
  --ac-row-glass: #32252d;
  --ac-row-surface: linear-gradient(108deg, #6b2537, #39252e 42%, #26232b 83%, #4a2934);
  --ac-row-edge: inset 0 0 0 2px #ffd68a, inset 5px 0 #f54755;
  --ac-row-reflection: linear-gradient(126deg, transparent 73%, #ffb79b14 73% 77%, transparent 77% 79%, #ffb79b14 79% 81%, transparent 81%);`,
  psp: `--ac-row-radius: .55rem;
  --ac-row-glass: #163359;
  --ac-row-surface: linear-gradient(177deg, #245685, #163961 55%, #112947);
  --ac-row-edge: inset 0 0 0 2px #cceeff, inset 0 6px 9px -6px #ffffffcc, inset 0 -7px 10px -8px #48baff;
  --ac-row-reflection: radial-gradient(ellipse 80% 138% at 66% -78%, #c7efff38, #ffffff0f 99%, transparent);`,
  nds: `--ac-row-radius: .35rem;
  --ac-row-glass: #163c55;
  --ac-row-surface: linear-gradient(175deg, #235a7b, #1a405f 68%, #12334c);
  --ac-row-edge: inset 0 0 0 2px #81ebff, inset 0 5px 6px -4px #bdefff;
  --ac-row-reflection: linear-gradient(150deg, #e0f9ff1a, transparent 56%);`,
  ps1: `--ac-row-radius: 6px;
  --ac-row-glass: #283b3c;
  --ac-row-surface: linear-gradient(180deg, #5a7774, #405956 19%, #293e3d 88%);
  --ac-row-edge:
    inset 0 0 0 1px #bcded5,
    inset 0 5px 8px -7px #e1fbf2,
    inset 0 -3px #162b2a94;
  --ac-row-reflection: linear-gradient(106deg, #ddfff018, transparent 55%);`,
  nes: `--ac-row-radius: 3px;
  --ac-row-glass: #282729;
  --ac-row-surface: linear-gradient(180deg, #8f3433, #652227 21%, #42171b 82%, #341619);
  --ac-row-edge:
    inset 0 0 0 2px #fff1d9, inset 6px 0 #ff4338,
    inset 0 5px 8px -7px #f7ded4,
    inset 0 -3px #1a1819a6;
  --ac-row-reflection:
    linear-gradient(102deg, #ecdfd715, transparent 48%),
    repeating-linear-gradient(90deg, #09080a44 0 2px, #dbcec019 2px 3px, transparent 3px 6px) right 6px top / 36px 28% no-repeat;`,
  gb: `--ac-row-radius: .25rem .25rem .85rem .25rem;
  --ac-row-glass: #283120;
  --ac-row-surface: linear-gradient(110deg, #505d32, #333e28 65%, #3c4929);
  --ac-row-edge: inset 0 0 0 2px #deef95, inset 0 4px 3px -3px #fff;
  --ac-row-reflection: repeating-linear-gradient(#dfee8c08 0 1px, transparent 1px 3px);`,
  wii: `--ac-row-radius: 1rem;
  --ac-row-glass: #e7faff;
  --ac-row-surface: linear-gradient(177deg,#fff,#e2f9ff 60%,#c2edfa);
  --ac-row-edge: inset 0 0 0 3px #009acf, inset 0 0 0 5px #fff;
  --ac-row-reflection: linear-gradient(175deg,#fff7 40%,transparent 41%);`,
  gbc: `--ac-row-radius: .45rem .45rem 1rem .45rem;
  --ac-row-glass: #322550;
  --ac-row-surface: linear-gradient(112deg, #5d428f, #36295b 60%, #284360);
  --ac-row-edge: inset 0 0 0 2px #8cf6e1, inset 0 4px 5px -3px #fff;
  --ac-row-reflection: linear-gradient(145deg, #cfafff26, transparent 48%);`,
  dreamcast: `--ac-row-radius: .55rem;
  --ac-row-glass: #193755;
  --ac-row-surface: linear-gradient(115deg, #245583, #183d63 65%, #214969);
  --ac-row-edge: inset 0 0 0 2px #ffc18a, inset 5px 0 #ff6d28;
  --ac-row-reflection: radial-gradient(ellipse at 90% 135%, #7fd9ff38, transparent 56%);`,
  snes: `--ac-row-radius: 6px;
  --ac-row-glass: #32273f;
  --ac-row-surface: linear-gradient(180deg, #7056ac 0%, #523d91 19%, #332864 79%, #473578);
  --ac-row-edge:
    inset 0 0 0 2px #fff3bd,
    inset 0 4px 8px -6px #f4e3ff,
    inset 0 -3px #241b37a6;
  --ac-row-reflection: linear-gradient(103deg, #e0cafa1c, transparent 58%);`,
  gba: `--ac-row-radius: 9px;
  --ac-row-glass: #26394a;
  --ac-row-surface: linear-gradient(172deg, #56658d, #394a6c 24%, #263b4c 72%, #2d4a4b);
  --ac-row-edge: inset 0 0 0 1px #b4c7f5, inset 0 3px 7px -5px #f7effa;
  --ac-row-reflection:
    linear-gradient(112deg, #d2e0ff36, transparent 44%),
    linear-gradient(176deg, transparent 64%, #a5e1b724 100%);`,
  gamecube: `--ac-row-radius: 6px;
  --ac-row-glass: #392b52;
  --ac-row-surface: linear-gradient(155deg, #655589, #4a3b6b 34%, #372b53 77%, #48375e);
  --ac-row-edge: inset 0 0 0 1px #d4bcfa, inset 0 4px 8px -6px #ffeaff;
  --ac-row-reflection:
    radial-gradient(ellipse 56% 326% at 94% -128%, transparent 61%, #e6cdfc47 62% 65%, transparent 66%),
    linear-gradient(143deg, transparent 66%, #bd9cf826 67%, transparent 98%);`,
  blades: `--ac-native-achievement-control-focus: #d4ff70;
  --ac-native-achievement-control-fill: #315710;
  --ac-row-radius: 9px;
  --ac-row-glass: #244c0a;
  --ac-row-surface:
    radial-gradient(ellipse 75% 180% at 108% 172%, #7cb51c 58%, #b6e451 59%, #f0ffbc 60%, #8abf28 61%, transparent 64%),
    radial-gradient(ellipse 90% 210% at 104% 208%, transparent 69%, #cdff6966 70%, transparent 72%),
    linear-gradient(180deg, #54871c, #345e0d 47%, #244909 51%, #365e10);
  --ac-row-edge: inset 0 0 0 2px #d4ff76, inset 0 4px 8px -4px #fff, inset 0 -4px 8px -4px #b2fc31;
  --ac-row-reflection: radial-gradient(ellipse 53% 18% at 28% 0%, #fff9, transparent);`,
  n64: `--ac-row-radius: 6px;
  --ac-row-glass: #282d3c;
  --ac-row-surface:
    linear-gradient(139deg, transparent 77%, #45659a37 77.15%, #3e50774a 87%, #70768d22 87.15%, transparent 96%),
    linear-gradient(179deg, #436ca3, #314d77 22%, #273b58 65%, #1e2f49);
  --ac-row-edge:
    inset 0 0 0 2px #a9d4ff,
    inset 0 5px 6px -4px #effaff,
    inset 0 -6px 7px -5px #509fff;
  --ac-row-reflection: linear-gradient(100deg, #a9cbff29, transparent 50%);`,
  ps2: `--ac-row-radius: 8px;
  --ac-row-glass: #10132c;
  --ac-row-surface:
    radial-gradient(ellipse at 74% 137%, #424ded70, transparent 57%),
    radial-gradient(ellipse at 72% -26%, #7863bf30, transparent 58%),
    linear-gradient(#17172d, #090a17 65%, #181949);
  --ac-row-edge:
    inset 0 0 0 1px #8fbbff,
    inset 0 5px 9px -8px #dcefff,
    inset 0 -6px 12px -8px #76daff;
  --ac-row-reflection:
    radial-gradient(circle at 62% 83%, #e5edff 0 1px, #76daff 2px, #284fff75 4px, transparent 11px),
    radial-gradient(circle at 69% 29%, #e5edff 0 1px, #76daff 2px, #284fff59 5px, transparent 12px),
    radial-gradient(circle at 75% 73%, #76daffa9, #284fff45 4px, transparent 8px);`,
  ps3: `--ac-native-achievement-control-focus: #edfcff;
  --ac-native-achievement-control-fill: #154674;
  --ac-row-radius: 6px;
  --ac-row-glass: #111e30;
  --ac-row-soft: #c9d8e8;
  --ac-row-scrim: #07111e66;
  --ac-row-text-shadow: #07111ecc;
  --ac-row-surface:
    radial-gradient(ellipse 117% 148% at 12% 175%, transparent 83%, #6588ac12 85%, #809ebc44 88%, #bcedff91 89%, #6588ac33 91%, transparent 97%),
    radial-gradient(ellipse 99% 165% at 75% -85%, transparent 79%, #6d8aa733 84%, #d5e1ee3d 85%, #6588ac22 89%, transparent 96%),
    linear-gradient(180deg, #397fb2, #185382 23%, #0c345f 70%, #112c52);
  --ac-row-edge:
    inset 0 0 0 1px #edfcff,
    inset 0 2px 6px -2px #c5f8ff, inset 0 -2px 6px -2px #76dfff;
  --ac-row-reflection:
    radial-gradient(ellipse 115% 131% at 28% 202%, transparent 89%, #a5c1dc38 93%, #d5e1ee55 94%, transparent 97%),
    radial-gradient(ellipse 51% 9% at 36% 0%, #f0f6ffad, transparent);`,
  ps4: `--ac-native-achievement-control-focus: #f0fbff;
  --ac-native-achievement-control-fill: #0056b9;
  --ac-row-radius: 3px;
  --ac-row-glass: #102954;
  --ac-row-soft: #d8ebff;
  --ac-row-scrim: #05173ab0;
  --ac-row-text-shadow: #05173ad9;
  --ac-row-surface:
    linear-gradient(128deg, transparent 59%, #4aa6ff20 59.15%, #2f85e966 74%, #92d3ff7d 74.2%, #104a9850 74.5%, transparent 89%),
    linear-gradient(153deg, transparent 62%, #1764c034 62.1%, #46a9ff40 82%, #46a9ff0e 82.3%),
    radial-gradient(ellipse at 83% -52%, #399bf47d, transparent 72%),
    linear-gradient(112deg, #0156b6, #063788 49%, #006acc);
  --ac-row-edge:
    inset 0 0 0 2px #f0fbff, inset 0 0 10px #50ceff77,
    inset 0 6px 10px -9px #e1f3ff;
  --ac-row-reflection:
    linear-gradient(129deg, transparent 61%, #9edbff35 61.2%, #46a9ff00 63.4%, transparent 67%),
    linear-gradient(113deg, transparent 72%, #46a9ff24 72.2%, #a4dbff32 78%, transparent 78.3%);`,
  ps5: `--ac-native-achievement-control-focus: #ffffff;
  --ac-native-achievement-control-fill: #204781;
  --ac-row-radius: 8px;
  --ac-row-glass: #171a24;
  --ac-row-surface:
    radial-gradient(ellipse 74% 106% at 88% 176%, #398bff75, transparent 76%),
    radial-gradient(ellipse 59% 68% at 14% -46%, #e2edf858, transparent 94%),
    linear-gradient(178deg, #434d60, #293346 35%, #182236 72%, #10182b);
  --ac-row-edge:
    inset 0 0 0 2px #ffffff,
    inset 0 7px 12px -10px #f6f7fb,
    inset 0 -8px 15px -11px #70caff;
  --ac-row-reflection:
    radial-gradient(ellipse 43% 14% at 22% 0%, #f6f7fbb3, #e2edf838 47%, transparent),
    radial-gradient(ellipse 42% 23% at 83% 108%, #aad9ff65, #5296e829 56%, transparent);`,
} as const;

export const retroBackdrops = {
  genesis: `repeating-linear-gradient(90deg, #ffffff06 0 1px, transparent 1px 24px),
    repeating-linear-gradient(#ffffff06 0 1px, transparent 1px 24px),
    radial-gradient(ellipse at 98% 0%, #512232, transparent 53%),
    linear-gradient(150deg, #24252b, #101116)`,
  psp: `radial-gradient(ellipse 96% 65% at 73% -26%, #0079cb99, transparent 98%),
    linear-gradient(145deg, #142945, #080f1a 73%)`,
  nds: `repeating-linear-gradient(#c0e0ff08 0 1px, transparent 1px 16px),
    repeating-linear-gradient(90deg, #c0e0ff08 0 1px, transparent 1px 16px),
    linear-gradient(155deg, #354a61, #142132 75%)`,
  ps1: `radial-gradient(ellipse at 86% 6%, #617be289, transparent 53%),
    radial-gradient(circle at 81% -18%, transparent 52%, #8fbfff33 52.2%, #090f1455 52.6%, transparent 53%),
    radial-gradient(circle at 81% -18%, transparent 58%, #87979d16 58.2%, #090f1455 58.6%, transparent 59%),
    linear-gradient(160deg, #263e92, #101e5c 49%, #060b2a)`,
  nes: `radial-gradient(ellipse at 87% 1%, #b52b2733, transparent 53%),
    linear-gradient(90deg, transparent 78%, #07070966 78% 89%, #fbfaf522 89% 89.2%, transparent 89.2%),
    linear-gradient(180deg, transparent 34%, #efeee623 34.2%, #06060866 34.5% 39%, transparent 39.2%),
    linear-gradient(155deg, #37383a, #212225 52%, #101113)`,
  gb: `linear-gradient(155deg, #454550, #202127 74%)`,
  wii: `repeating-linear-gradient(0deg,#6786950a 0 1px,transparent 1px 4px),
    radial-gradient(ellipse at 42% 0%, #fff, transparent 80%),
    linear-gradient(#e9f1f3,#cadce2)`,
  gbc: `radial-gradient(ellipse at 12% -10%, #a374ef55, transparent 54%),
    radial-gradient(ellipse at 105% 90%, #4b76ad38, transparent 48%),
    linear-gradient(155deg, #382454, #19122e 70%)`,
  gamecube: `radial-gradient(ellipse at 30% 46%, #110e2ce0, transparent 79%),
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1200 700' preserveAspectRatio='xMaxYMid slice'%3E%3Cdefs%3E%3Cg id='block' stroke='%23dfd3ff' stroke-width='1' stroke-opacity='.3'%3E%3Cpath fill='%23c9aaff' d='M0 0l86-50 86 50-86 50Z'/%3E%3Cpath fill='%238357de' d='M0 0l86 50v100L0 100Z'/%3E%3Cpath fill='%233c359e' d='M86 50l86-50v100l-86 50Z'/%3E%3C/g%3E%3C/defs%3E%3Cg opacity='.26'%3E%3Cuse href='%23block' x='748' y='186'/%3E%3Cuse href='%23block' x='920' y='186'/%3E%3Cuse href='%23block' x='834' y='236'/%3E%3Cuse href='%23block' x='1006' y='236'/%3E%3Cuse href='%23block' x='920' y='286'/%3E%3Cuse href='%23block' x='1006' y='136'/%3E%3C/g%3E%3C/svg%3E"),
    radial-gradient(ellipse at 85% 32%, #554491, transparent 57%),
    linear-gradient(145deg, #241944, #151136 62%, #090820)`,
  gba: `radial-gradient(ellipse 65% 100% at 122% 55%, transparent 68%, #aaaaff22 68.2%, #08093144 69%, transparent 70%),
    radial-gradient(ellipse 67% 102% at 122% 55%, transparent 68%, #aaaaff18 68.2%, #08093133 69%, transparent 70%),
    radial-gradient(ellipse at 32% -12%, #9390ff64, transparent 62%),
    radial-gradient(ellipse at 104% 91%, #7976de33, transparent 58%),
    linear-gradient(154deg, #37376e, #232453 39%, #171937 77%, #14172d)`,
  snes: `radial-gradient(ellipse at 10% 0%, #7963bc78, transparent 54%),
    linear-gradient(174deg, transparent 61%, #cdc9ff26 61.15%, #08071d80 61.45%, transparent 63%),
    linear-gradient(174deg, transparent 66%, #cabcd016 66.15%, #0e0c1460 66.45%, transparent 68%),
    linear-gradient(156deg, #373251, #211d38 52%, #131124)`,
  dreamcast: `radial-gradient(ellipse 66% 118% at 108% 90%, transparent 69%, #92d5ff19 69.25%, transparent 70% 76%, #a7d9fa18 76.25%, transparent 77%),
    radial-gradient(ellipse at 2% 2%, #365879, transparent 70%),
    linear-gradient(145deg, #1a3855, #0d1d30)`,
} as const;

export const serviceBackdrops = {
  steam: `linear-gradient(160deg, #202a32, #171d23 48%, #14191f)`,
  gog: `radial-gradient(ellipse at 93% -12%, #52268c 0%, transparent 53%),
    linear-gradient(151deg, #211535, #110e1c 72%)`,
  xboxNetwork: `radial-gradient(ellipse 75% 128% at 112% 114%, transparent 65%, #39d38318 71%, transparent 72%),
    radial-gradient(ellipse 80% 130% at 115% 114%, transparent 70%, #18ae8024 76%, transparent 76.3%),
    radial-gradient(ellipse at 87% 1%, #006b4777 0%, transparent 58%),
    linear-gradient(155deg, #161c20, #090d0d 73%)`,
} as const;
