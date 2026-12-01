import type { NativeTrophyGrade } from "./decky-native-steam-achievement-types";
import { nativeSteamTrophyGrade } from "./native-localization";

type CupGrade = Exclude<NativeTrophyGrade, "platinum">;

const trophyPalette: Record<CupGrade, readonly [string, string, string]> = {
  bronze: ["#ffe1c9", "#ce895d", "#8c4d2d"],
  silver: ["#ffffff", "#bac6d6", "#67798e"],
  gold: ["#fff4bf", "#edbc56", "#a96c19"],
};

function trophyIconUrl([light, metal, shadow]: readonly [string, string, string]): string {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">'
    + '<defs><linearGradient id="cup" x2="1" y2="0"><stop stop-color="' + shadow + '"/>'
    + '<stop offset=".35" stop-color="' + light + '"/><stop offset=".68" stop-color="' + metal + '"/>'
    + '<stop offset="1" stop-color="' + shadow + '"/></linearGradient></defs>'
    + '<path d="M7 5H3v2c0 3 2 5 5 5m9-7h4v2c0 3-2 5-5 5" fill="none" stroke="' + metal + '" stroke-width="1.8" stroke-linejoin="round"/>'
    + '<path d="M6 3.5h12v5a6 6 0 0 1-5 6v3.2l3.8 1.4v2H7.2v-2l3.8-1.4v-3.2a6 6 0 0 1-5-6z" fill="url(#cup)" stroke="' + light + '" stroke-width=".6"/>'
    + '<path d="M8.5 5.5V8a4.2 4.2 0 0 0 1.4 3.1" fill="none" stroke="' + light + '" stroke-linecap="round"/></svg>';
  return "data:image/svg+xml," + encodeURIComponent(svg);
}

const platinumTrophy = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <defs>
    <radialGradient id="orb" cx="33%" cy="29%" r="72%">
      <stop stop-color="#e1ffff"/><stop offset=".24" stop-color="#62dfff"/>
      <stop offset=".66" stop-color="#236ce6"/><stop offset="1" stop-color="#162d76"/>
    </radialGradient>
    <linearGradient id="metal" x2="1" y2=".12">
      <stop stop-color="#557092"/><stop offset=".23" stop-color="#e7f6ff"/>
      <stop offset=".49" stop-color="#8baacb"/><stop offset=".72" stop-color="#f5fdff"/>
      <stop offset="1" stop-color="#6888af"/>
    </linearGradient>
  </defs>
  <circle cx="12" cy="8.5" r="6.1" fill="url(#orb)" stroke="#b6ecff" stroke-width=".65"/>
  <path d="M8.2 6.7 12.2 3.8 15.9 6.5 15 11.6 9.3 11.5Z M8.2 6.7l7.7-.2M12.2 3.8l-.4 9.5" fill="none" stroke="#d7f6ff" stroke-opacity=".64" stroke-width=".45"/>
  <path d="M8.4 5.2v2.6m-1.3-1.3h2.6" stroke="#fff" stroke-width=".6" stroke-linecap="round"/>
  <path d="M4.6 6.2C1.4 8.6 2.4 13 5 15.4c2.6 2.6 4.4 3.1 4.5 5.6l-2.8 1.1v.8h10.6v-.8L14.5 21c.1-2.5 1.9-3 4.5-5.6 2.6-2.4 3.6-6.8.4-9.2 1.1 3-.1 5.1-2.1 6.4-2.2 1.4-4.1 2.7-5.3 5.2-1.2-2.5-3.1-3.8-5.3-5.2-2-1.3-3.2-3.4-2.1-6.4Z"
    fill="url(#metal)" stroke="#d5ecff" stroke-width=".5" stroke-linejoin="round"/>
  <path d="M10.8 18.1c.5.8.7 1.9.8 2.9M8.9 22.1h6.2" fill="none" stroke="#f3fcff" stroke-width=".48" stroke-linecap="round"/>
</svg>`;

const trophyIcons = {
  bronze: trophyIconUrl(trophyPalette.bronze),
  silver: trophyIconUrl(trophyPalette.silver),
  gold: trophyIconUrl(trophyPalette.gold),
  platinum: "data:image/svg+xml," + encodeURIComponent(platinumTrophy),
};

export function isNativeTrophyGrade(value: unknown): value is NativeTrophyGrade {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(trophyIcons, value);
}

export const nativeTrophyGradeIconStyle = {
  display: "inline-block",
  height: "1.15em",
  width: "1.15em",
  marginInlineEnd: "0.35em",
  verticalAlign: "-0.2em",
  pointerEvents: "none",
} as const;

export function nativeTrophyGradeIcon(grade: NativeTrophyGrade) {
  return { src: trophyIcons[grade], alt: nativeSteamTrophyGrade(grade) };
}
