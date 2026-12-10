import atkinsonLatinRegular from "./assets/qam-fonts/atkinson-hyperlegible-next-latin-400-normal.woff2";
import atkinsonLatinMedium from "./assets/qam-fonts/atkinson-hyperlegible-next-latin-500-normal.woff2";
import atkinsonLatinBold from "./assets/qam-fonts/atkinson-hyperlegible-next-latin-700-normal.woff2";
import atkinsonExtendedRegular from "./assets/qam-fonts/atkinson-hyperlegible-next-latin-ext-400-normal.woff2";
import atkinsonExtendedMedium from "./assets/qam-fonts/atkinson-hyperlegible-next-latin-ext-500-normal.woff2";
import atkinsonExtendedBold from "./assets/qam-fonts/atkinson-hyperlegible-next-latin-ext-700-normal.woff2";
import chakraLatin from "./assets/qam-fonts/chakra-petch-latin-600-normal.woff2";
import chakraExtended from "./assets/qam-fonts/chakra-petch-latin-ext-600-normal.woff2";
import plexRegular from "./assets/qam-fonts/ibm-plex-sans-cyrillic-400-normal.woff2";
import plexMedium from "./assets/qam-fonts/ibm-plex-sans-cyrillic-500-normal.woff2";
import plexSemibold from "./assets/qam-fonts/ibm-plex-sans-cyrillic-600-normal.woff2";
import plexBold from "./assets/qam-fonts/ibm-plex-sans-cyrillic-700-normal.woff2";

const latin = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
const latinExtended = "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF";
const cyrillic = "U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116";

const face = (family: string, url: string, weight: number, range: string): string => `
  @font-face {
    font-family: "${family}";
    src: url("${url}") format("woff2");
    font-style: normal;
    font-weight: ${weight};
    font-display: swap;
    unicode-range: ${range};
  }
`;

export const qamProviderFontFaces = [
  face("AC Atkinson Hyperlegible Next", atkinsonExtendedRegular, 400, latinExtended),
  face("AC Atkinson Hyperlegible Next", atkinsonLatinRegular, 400, latin),
  face("AC Atkinson Hyperlegible Next", atkinsonExtendedMedium, 500, latinExtended),
  face("AC Atkinson Hyperlegible Next", atkinsonLatinMedium, 500, latin),
  face("AC Atkinson Hyperlegible Next", atkinsonExtendedBold, 700, latinExtended),
  face("AC Atkinson Hyperlegible Next", atkinsonLatinBold, 700, latin),
  face("AC Chakra Petch", chakraExtended, 600, latinExtended),
  face("AC Chakra Petch", chakraLatin, 600, latin),
  face("AC IBM Plex Sans", plexRegular, 400, cyrillic),
  face("AC IBM Plex Sans", plexMedium, 500, cyrillic),
  face("AC IBM Plex Sans", plexSemibold, 600, cyrillic),
  face("AC IBM Plex Sans", plexBold, 700, cyrillic),
].join("");
