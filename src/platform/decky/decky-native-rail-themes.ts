// Shared by the My Achievements hero and the native Your Stuff rail.
export const achievementMeter = {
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
