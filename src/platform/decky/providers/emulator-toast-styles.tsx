import { milestoneEnabled, type Milestone } from "../decky-milestones";
import { MilestoneToastBadge } from "../ac-milestone-symbol";
import { markKind, milestoneSymbols, milestoneTitle } from "../decky-milestone-labels";
import type { EmulatorToastConsole, EmulatorToastMode, EmulatorToastPreferences } from "@core/settings";
import type { ToastNotification } from "@decky/api";
import ps2Badge from "../assets/achievement-badge/ps2.svg";
import xbox360Medallion from "../assets/achievement-badge/xbox-360-medallion.svg";
import { PS2_CRYSTAL_ART } from "../decky-native-ps2-crystals";
import { nativeTrophyGradeIcon } from "../decky-native-trophy-grade-icon";
import type { NativeTrophyGrade } from "../decky-native-steam-achievement-types";
import { readDeckySettings } from "../decky-settings";
import { formatNativeSteamNumber, formatNativeSteamPercent, nativeSteamText as t } from "../native-localization";
import { emulatorToastDurationMs as duration, emulatorToastGapMs } from "./emulator-achievement-toast";
import {
  createEmulatorToastPlayback, EmulatorToastHeading, emulatorToastSoundOptions,
  getEmulatorToastLayout, resolveEmulatorToastSound, type AchievementToastSource, type ToastSound,
} from "./emulator-toast-presentation";

const xeniaPopup = ".DeckyGamepadUIPopupToast.ac-xenia-unlock-toast";
const xeniaCss = `
  ${xeniaPopup} {
    --ac-xenia-orb-radius: 27px;
    pointer-events: none;
    box-sizing: border-box;
    position: relative;
    inset-inline-start: -10px;
    display: grid;
    grid-template-columns: 52px minmax(0, 1fr);
    align-items: center;
    column-gap: 6px;
    inline-size: max-content;
    max-inline-size: min(412px, calc(100vw - 8px), 100%);
    min-block-size: 64px;
    padding: 8px 18px 8px 7px;
    margin-inline: auto;
    border: 2px solid #9fa8a1;
    border-radius: 999px;
    color: #f1f3ef;
    background:
      radial-gradient(100% 125% at 3% 112%, #91ba381f 0%, transparent 66%),
      linear-gradient(180deg, #79807d 0%, #575e5b 19%, #373d3a 49%, #282e2b 61%, #202622 100%);
    box-shadow: inset 0 1px 0 #f1f6eaae, inset 0 -1px 0 #a6c85c66;
    animation: ac-xenia-unlock-capsule ${duration}ms cubic-bezier(.36, 0, .24, 1) both;
  }
  ${xeniaPopup} .ac-xenia-unlock-copy {
    grid-column: 2;
    min-width: 0;
    padding-inline: 0;
    color: #f1f3ef;
    animation: ac-xenia-unlock-copy ${duration}ms ease-out both;
  }
  ${xeniaPopup} .ac-xenia-unlock-grade { width: 15px; height: 15px; margin-inline-end: 5px; vertical-align: text-bottom; }
  ${xeniaPopup} .ac-xenia-unlock-score { color: #dceaba; font-weight: 550; }
  ${xeniaPopup} .ac-xenia-unlock-heading { color: #fcfdf9; font-weight: 550; }
  ${xeniaPopup} .ac-xenia-unlock-message {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .ac-xenia-unlock-mark {
    box-sizing: border-box;
    display: block;
    position: relative;
    width: 44px;
    height: 44px;
    margin: auto;
    border-radius: 50%;
    overflow: hidden;
    background: url("${xbox360Medallion}") center / contain no-repeat;
    box-shadow: 0 0 0 1px #202722, 0 0 6px #bdda5450;
  }
  ${xeniaPopup} .ac-xenia-unlock-mark {
    position: absolute;
    inset-block-start: 50%;
    inset-inline-start: 34px;
    width: 45px;
    height: 45px;
    transform: translate(-50%, -50%);
    animation: ac-xenia-unlock-orb ${duration}ms cubic-bezier(.36, 0, .24, 1) both;
  }
  ${xeniaPopup}:dir(rtl) .ac-xenia-unlock-mark { transform: translate(50%, -50%); }
  @keyframes ac-xenia-unlock-capsule {
    0%, 10%, 12%, 94%, 100% {
      clip-path: inset(calc(50% - var(--ac-xenia-orb-radius)) calc(50% - var(--ac-xenia-orb-radius)) round 999px);
    }
    0% { opacity: 0; transform: translateY(9px) scale(.93); }
    10%, 12%, 94% { opacity: 1; transform: none; }
    24%, 79% { opacity: 1; clip-path: inset(0 round 999px); }
    100% { opacity: 0; transform: translateY(7px) scale(.95); }
  }
  @keyframes ac-xenia-unlock-orb {
    0%, 12%, 94%, 100% { inset-inline-start: 50%; }
    24%, 79% { inset-inline-start: 34px; }
  }
  @keyframes ac-xenia-unlock-copy {
    0%, 20%, 87%, 100% { opacity: 0; }
    28%, 77% { opacity: 1; }
  }
  @media (prefers-reduced-motion: reduce) {
    ${xeniaPopup}, ${xeniaPopup} .ac-xenia-unlock-copy, ${xeniaPopup} .ac-xenia-unlock-mark { animation: none; }
  }
`;

const rpcs3Popup = ".DeckyGamepadUIPopupToast.ac-rpcs3-trophy-toast";
// Decky supplies clipping wrappers around both text slots. Size the wrappers
// as well as the text, even when a game has no trophy artwork.
function trophyCopy(popup: string, copy: string) {
  return `
    ${popup} { height: auto; max-height: none; }
    ${popup} > :has(> img, .ac-ctoast__mile) { margin: 0; width: 44px; height: 44px; grid-column: 1; grid-row: 1; }
    ${popup} .${copy} {
      grid-column: 2; grid-row: 1; display: flex; flex-direction: column; align-items: stretch;
      justify-content: center; gap: 2px; margin: 0; width: 100%; max-width: none; height: auto;
    }
    ${popup} .${copy} > * > * {
      white-space: normal !important; width: 100%; overflow: visible;
      height: auto !important; max-height: none !important;
    }
    ${popup} .${copy} > * {
      display: block; min-width: 0; width: 100%; max-width: none; height: auto; max-height: none;
      margin: 0; padding: 0; white-space: normal; overflow: visible; text-align: start;
      font-size: 13px; line-height: 16px; overflow-wrap: anywhere;
    }
  `;
}
const rpcs3Css = `
  ${trophyCopy(rpcs3Popup, "ac-rpcs3-trophy-copy")}
  ${rpcs3Popup} {
    pointer-events: none;
    box-sizing: border-box;
    display: grid;
    align-items: center;
    grid-template-columns: 44px minmax(0, 1fr);
    gap: 10px;
    min-height: 60px;
    width: 100%;
    padding: 7px 12px 7px 8px;
    border: 1px solid #929eaa70;
    border-radius: 6px;
    background: linear-gradient(180deg, #363b42fa, #1d2026fa);
    box-shadow: inset 0 1px #eff4ff1c, 0 2px 6px #0006;
    color: #f4f6fb;
    animation: ac-rpcs3-trophy-in ${duration}ms ease both;
  }
  ${rpcs3Popup} .ac-rpcs3-trophy-copy { min-width: 0; padding: 0; color: inherit; }
  ${rpcs3Popup} .ac-rpcs3-trophy-name {
    display: flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
  }
  ${rpcs3Popup} .ac-rpcs3-trophy-name > span {
    min-width: 0; flex: 1; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
    white-space: normal;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .ac-rpcs3-trophy-art {
    display: block;
    width: 44px;
    height: 44px;
    object-fit: contain;
    flex-shrink: 0;
  }
  .ac-rpcs3-trophy-grade { width: 16px; height: 16px; flex-shrink: 0; }
  @keyframes ac-rpcs3-trophy-in {
    0% { opacity: 0; transform: translateX(14px); }
    7%, 91% { opacity: 1; transform: none; }
    100% { opacity: 0; transform: translateX(10px); }
  }
  @media (prefers-reduced-motion: reduce) { ${rpcs3Popup} { animation: none; } }
`;

const shadps4Popup = ".DeckyGamepadUIPopupToast.ac-shadps4-trophy-toast";
const shadps4Css = `
  ${trophyCopy(shadps4Popup, "ac-shadps4-trophy-copy")}
  ${shadps4Popup} {
    pointer-events: none;
    box-sizing: border-box;
    width: 100%;
    min-height: 60px;
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr);
    align-items: center;
    gap: 12px;
    padding: 8px 12px 8px 9px;
    border: 1px solid #485568;
    border-inline-start: 2px solid #6b9fdf;
    border-radius: 2px;
    background: linear-gradient(180deg, #212631fa, #11151cfa);
    color: #f3f6fa;
    box-shadow: inset 0 1px #dae8ff1a, 0 2px 6px #0007;
    animation: ac-shadps4-trophy-in ${duration}ms ease both;
  }
  ${shadps4Popup} .ac-shadps4-trophy-copy { color: inherit; min-width: 0; padding: 0; }
  ${shadps4Popup} .ac-shadps4-trophy-art {
    display: block; width: 44px; height: 44px; object-fit: contain; background: #080c12;
  }
  ${shadps4Popup} .ac-shadps4-trophy-title {
    white-space: normal !important; overflow-wrap: anywhere;
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
  }
  ${shadps4Popup} .ac-shadps4-trophy-caption {
    display: flex; align-items: center; gap: 6px; color: #c2cddd;
  }
  ${shadps4Popup} .ac-shadps4-trophy-caption > span {
    flex: 1; min-width: 0; white-space: normal; overflow-wrap: anywhere;
  }
  ${shadps4Popup} .ac-shadps4-trophy-grade { width: 15px; height: 15px; flex-shrink: 0; }
  @keyframes ac-shadps4-trophy-in {
    0% { opacity: 0; transform: translateX(-24px); }
    8%, 90% { opacity: 1; transform: none; }
    100% { opacity: 0; transform: none; }
  }
  @media (prefers-reduced-motion: reduce) { ${shadps4Popup} { animation: none; } }
`;

const pcsx2Popup = ".DeckyGamepadUIPopupToast.ac-pcsx2-achievement-toast";
const pcsx2Css = `
  ${pcsx2Popup} {
    pointer-events: none; box-sizing: border-box; display: grid; align-items: center;
    grid-template-columns: 44px minmax(0, 1fr); gap: 10px; min-height: 60px; width: 100%;
    padding: 8px 12px; border: 1px solid #879dffad; border-radius: 6px;
    background: linear-gradient(90deg, #0d0e20 35%, transparent),
      ${PS2_CRYSTAL_ART} right -18px bottom -18px / 136px auto no-repeat,
      radial-gradient(ellipse at 92% 120%, #30277d, transparent 72%),
      linear-gradient(175deg, #191837, #070814 75%);
    color: #e5edff;
    box-shadow: inset 0 1px #b6ceff48, inset 0 -7px 15px -12px #557aff, 0 2px 6px #0009;
    animation: ac-pcsx2-toast-in ${duration}ms ease both;
  }
  ${pcsx2Popup} .ac-pcsx2-art {
    width: 44px; height: 44px; object-fit: contain; border-radius: 3px; background: #070815;
  }
  ${pcsx2Popup} .ac-pcsx2-mark { display: block; width: 44px; filter: drop-shadow(0 0 3px #5675ff); }
  ${pcsx2Popup} .ac-pcsx2-copy { color: inherit; min-width: 0; padding: 0; }
  ${pcsx2Popup} .ac-pcsx2-title {
    white-space: normal; overflow-wrap: anywhere;
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
  }
  ${pcsx2Popup} .ac-pcsx2-grade { width: 15px; height: 15px; flex-shrink: 0; }
  ${pcsx2Popup} .ac-pcsx2-caption { display: flex; flex-wrap: wrap; column-gap: .5em; color: #b9c9ed; }
  @keyframes ac-pcsx2-toast-in {
    0% { opacity: 0; transform: translateY(-6px); }
    7%, 92% { opacity: 1; transform: none; }
    100% { opacity: 0; }
  }
  @media (prefers-reduced-motion: reduce) { ${pcsx2Popup} { animation: none; } }
`;

export function rareToastEnabled(rate: number | undefined) {
  return rate !== undefined && rate > 0 && rate < 10 && milestoneEnabled(rate < 1 ? "ultra" : "rare");
}

export function toastHeading(heading: string, rate: number | undefined, special: boolean, trophy = false) {
  if (special || rate === undefined || !Number.isFinite(rate) || rate < 0 || rate > 100) return heading;
  const label = rareToastEnabled(rate) ? t(trophy ? "toastRareTrophy" : "toastRareAchievement") : heading;
  return label + " · " + formatNativeSteamPercent(rate / 100);
}

interface ToastContent {
  readonly milestone?: Milestone | undefined;
  readonly globalRate?: number | undefined;
  readonly title: string;
  readonly art?: string | undefined;
  readonly grade?: NativeTrophyGrade | "unknown" | undefined;
  readonly gamerscore?: number | undefined;
  readonly points?: number | undefined;
  readonly raMode?: "hardcore" | "softcore" | undefined;
  readonly completed?: boolean;
}

const common = { duration, showToast: true } as const;

function toastLogo(art: string | undefined, award: Milestone | undefined) {
  return (artClass: string, fallbackClass?: string) => {
    if (!art) return fallbackClass ? { logo: <img className={fallbackClass} src={ps2Badge} alt="PlayStation 2" /> } : {};
    if (!award) return { logo: <img className={artClass} src={art} alt="" /> };
    return { logo: <span className={artClass} style={{ display: "block", position: "relative", width: 44, height: 44 }}>
      <img src={art} alt="" style={{ display: "block", width: "100%", height: "100%", objectFit: "contain" }}
        onError={event => { event.currentTarget.parentElement?.style.setProperty("visibility", "hidden"); }} />
      <MilestoneToastBadge kind={markKind(award)} />
    </span> };
  };
}

/** Present the earned data using the source console's preferences and the chosen visual style. */
export async function showEmulatorConsoleToast(
  source: EmulatorToastConsole, unlock: ToastContent, isCurrent: () => boolean,
  mode: Exclude<EmulatorToastMode, "off">,
  customHeading?: string,
): Promise<ToastNotification | undefined> {
  const { toaster } = await import("@decky/api");
  if (!isCurrent()) return undefined;
  const special = unlock.grade === "platinum" || unlock.completed === true;
  const heading = customHeading ?? (unlock.grade === "platinum" ? t("emulatorToastPlatinumEarned")
    : unlock.completed ? t("emulatorToastCompleted", { percent: formatNativeSteamPercent(1) })
      : t(source === "rpcs3" || source === "shadps4" ? "rpcs3TrophyUnlocked" : "xeniaAchievementUnlocked"));
  const grade = unlock.grade === undefined || unlock.grade === "unknown" ? undefined : nativeTrophyGradeIcon(unlock.grade);
  const art = unlock.art ?? grade?.src;
  const score = unlock.gamerscore === undefined ? undefined : `${formatNativeSteamNumber(unlock.gamerscore)}G`;
  const logo = toastLogo(art, unlock.art ? unlock.milestone : undefined);

  if (mode === "steam") {
    const artwork = source === "xenia" ? {} : source === "pcsx2" ? logo("ac-pcsx2-art", "ac-pcsx2-mark")
      : logo(source === "rpcs3" ? "ac-rpcs3-trophy-art" : "ac-shadps4-trophy-art");
    return toaster.toast({ ...common, ...artwork,
      title: unlock.milestone ? milestoneTitle(unlock.milestone, unlock.globalRate, !!grade) : toastHeading(heading, unlock.globalRate, special, !!grade), body: score === undefined ? unlock.title : `${score} · ${unlock.title}`,
      ...(grade === undefined ? {} : { subtext: grade.alt }), playSound: true,
    });
  }

  const preferences = readDeckySettings().emulatorToastByConsole[source];
  const sound = await resolveEmulatorToastSound(source, special ? preferences.completionSound ?? "default" : preferences.sound, special);
  return showConsoleStyleAchievementToast(preferences.style ?? source, source, preferences, unlock, heading, sound, isCurrent);
}

export async function showConsoleStyleAchievementToast(
  style: EmulatorToastConsole, source: AchievementToastSource, preferences: EmulatorToastPreferences,
  unlock: ToastContent, heading: string, sound: ToastSound, isCurrent: () => boolean,
  play = createEmulatorToastPlayback(sound, isCurrent, source),
): Promise<ToastNotification | undefined> {
  const { toaster } = await import("@decky/api");
  if (!isCurrent()) return undefined;
  const special = unlock.grade === "platinum" || unlock.completed === true;
  const grade = unlock.grade === undefined || unlock.grade === "unknown" ? undefined : nativeTrophyGradeIcon(unlock.grade);
  const art = unlock.art ?? grade?.src;
  const score = unlock.gamerscore === undefined ? undefined : `${formatNativeSteamNumber(unlock.gamerscore)}G`;
  const logo = toastLogo(art, unlock.art ? unlock.milestone : undefined);
  const headingProps = { layout: getEmulatorToastLayout(style, preferences, source), play };
  const options = { ...common, expiration: duration + emulatorToastGapMs,
    ...emulatorToastSoundOptions(sound), showNewIndicator: false };
  const rare = !special && rareToastEnabled(unlock.globalRate);
  const award = unlock.milestone;
  const accent = award ? milestoneSymbols[markKind(award)].color : "";
  heading = award ? milestoneTitle(award, unlock.globalRate, source === "rpcs3" || source === "shadps4") : toastHeading(heading, unlock.globalRate, special, source === "rpcs3" || source === "shadps4");
  const popupClass = (name: string) => special ? `${name} ac-emulator-completion-toast` : name;
  const popupCss = (popup: string, css: string) => award ? css + "\n" + popup + " { border-color: "
    + accent + "; box-shadow: inset 0 0 12px " + accent
    + "33, 0 0 9px " + accent + "55; }" : special ? `${css}\n${popup}.ac-emulator-completion-toast {
    border-color: #e6ecfa;
    box-shadow: inset 0 1px 3px #ffffff42, 0 0 12px #9caee94d;
  }` : rare ? `${css}
    ${popup} { border-color: #ffce68; box-shadow: inset 0 0 12px #ffc64242, 0 0 8px #f7bb514d; }
  ` : css;
  const points = unlock.points === undefined ? undefined : t("emulatorToastPoints", { points: unlock.points });
  const raMode = unlock.raMode === undefined ? undefined
    : t(unlock.raMode === "hardcore" ? "emulatorToastHardcore" : "emulatorToastSoftcore");
  const metric = score ?? points;
  const detail = [metric, raMode].filter(Boolean).join(" · ");

  switch (style) {
    case "xenia":
      return toaster.toast({ ...options, className: popupClass("ac-xenia-unlock-toast"), contentClassName: "ac-xenia-unlock-copy",
        title: <EmulatorToastHeading {...headingProps} title={heading} className="ac-xenia-unlock-heading" popup={xeniaPopup} css={popupCss(xeniaPopup, xeniaCss)} />,
        body: <span className="ac-xenia-unlock-message">
          {grade && <img className="ac-xenia-unlock-grade" {...grade} />}
          {detail && <><strong className="ac-xenia-unlock-score">{detail}</strong> · </>}{unlock.title}
        </span>,
        logo: <span className="ac-xenia-unlock-mark" aria-hidden="true" />,
      });
    case "rpcs3":
      return toaster.toast({ ...options, ...logo("ac-rpcs3-trophy-art"), className: popupClass("ac-rpcs3-trophy-toast"), contentClassName: "ac-rpcs3-trophy-copy",
        title: <EmulatorToastHeading {...headingProps} title={heading} popup={rpcs3Popup} css={popupCss(rpcs3Popup, rpcs3Css)} />,
        body: <span className="ac-rpcs3-trophy-name">
          {grade && <img className="ac-rpcs3-trophy-grade" {...grade} />}
          <span>{unlock.title}{detail && ` · ${detail}`}</span>
        </span>,
      });
    case "shadps4":
      return toaster.toast({ ...options, ...logo("ac-shadps4-trophy-art"), className: popupClass("ac-shadps4-trophy-toast"), contentClassName: "ac-shadps4-trophy-copy",
        title: <EmulatorToastHeading {...headingProps} title={unlock.title} className="ac-shadps4-trophy-title" popup={shadps4Popup} css={popupCss(shadps4Popup, shadps4Css)} />,
        body: <span className="ac-shadps4-trophy-caption">
          {grade && <img className="ac-shadps4-trophy-grade" {...grade} />}
          <span>{heading}{detail && ` · ${detail}`}</span>
        </span>,
      });
    case "pcsx2":
      return toaster.toast({ ...options, ...logo("ac-pcsx2-art", "ac-pcsx2-mark"), className: popupClass("ac-pcsx2-achievement-toast"), contentClassName: "ac-pcsx2-copy",
        title: <EmulatorToastHeading {...headingProps} title={unlock.title} className="ac-pcsx2-title" popup={pcsx2Popup} css={popupCss(pcsx2Popup, pcsx2Css)} />,
        body: <span className="ac-pcsx2-caption">
          {grade && <img className="ac-pcsx2-grade" {...grade} />}
          <span>{heading}</span>
          {metric && <span>{metric}</span>}
          {raMode && <span>{raMode}</span>}
        </span>,
      });
  }
}
