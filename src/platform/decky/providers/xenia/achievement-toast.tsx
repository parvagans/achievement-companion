import type { ToastNotification } from "@decky/api";
import { useLayoutEffect, useRef } from "react";
// Sphere from Xbox 360's launch-era artwork, sourced from Audiobrain's project archive.
import xbox360Sphere from "../../assets/achievement-badge/xbox-360-toast-sphere.png";
import { callDeckyBackendMethod } from "../../decky-backend-bridge";
import { formatNativeSteamNumber, nativeSteamText as t } from "../../native-localization";

import type { EmulatorToastMode } from "@core/settings";
import {
  emulatorToastDurationMs as durationMs, emulatorToastGapMs as betweenToastsMs,
  isUInt32, placeEmulatorToast, silentSteamToastType, startEmulatorAchievementToasts,
  trackEmulatorUnlocks, type EmulatorUnlock,
} from "../emulator-achievement-toast";

interface XeniaUnlock extends EmulatorUnlock {
  readonly id: number;
  readonly gamerscore: number;
}

export const trackXeniaUnlocks = trackEmulatorUnlocks<XeniaUnlock>;

function isUnlock(row: EmulatorUnlock): row is XeniaUnlock {
  return isUInt32(row.id) && isUInt32((row as Partial<XeniaUnlock>).gamerscore);
}

const popup = ".DeckyGamepadUIPopupToast.ac-xenia-unlock-toast";
const toastCss = `
  ${popup} {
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
    animation: ac-xenia-unlock-capsule ${durationMs}ms cubic-bezier(.36, 0, .24, 1) both;
  }
  ${popup} .ac-xenia-unlock-copy {
    min-width: 0;
    padding-inline: 0;
    color: #f1f3ef;
    animation: ac-xenia-unlock-copy ${durationMs}ms ease-out both;
  }
  ${popup} .ac-xenia-unlock-score { color: #dceaba; font-weight: 550; }
  ${popup} .ac-xenia-unlock-heading { color: #fcfdf9; font-weight: 550; }
  ${popup} .ac-xenia-unlock-message {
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
    background:
      conic-gradient(from -88deg, #82bd2a 0deg 84deg, #252b25 84deg 95deg, #858b85 95deg 173deg,
        #252b25 173deg 184deg, #858b85 184deg 263deg, #252b25 263deg 275deg,
        #858b85 275deg 349deg, #252b25 349deg 360deg);
    box-shadow: 0 0 0 1px #202722, 0 0 6px #bdda5450;
  }
  .ac-xenia-unlock-mark::before {
    content: "";
    position: absolute;
    inset: 3px;
    border-radius: 50%;
    background: url("${xbox360Sphere}") center / contain no-repeat;
  }
  ${popup} .ac-xenia-unlock-mark {
    position: absolute;
    inset-block-start: 50%;
    inset-inline-start: 34px;
    width: 45px;
    height: 45px;
    transform: translate(-50%, -50%);
    animation: ac-xenia-unlock-orb ${durationMs}ms cubic-bezier(.36, 0, .24, 1) both;
  }
  ${popup}:dir(rtl) .ac-xenia-unlock-mark { transform: translate(50%, -50%); }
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
    ${popup}, ${popup} .ac-xenia-unlock-copy, ${popup} .ac-xenia-unlock-mark { animation: none; }
  }
`;

function XeniaToastHeading({ playChime }: { readonly playChime: () => void }) {
  const heading = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (!heading.current?.closest(popup)) return;
    const restore = placeEmulatorToast(`
      left: 50% !important;
      right: auto !important;
      bottom: 28px !important;
      translate: -50% 0;
      width: min(420px, calc(100vw - 24px)) !important;
      height: 76px !important;
      margin: 0 !important;
    `);
    playChime();
    return restore;
  }, [playChime]);
  return <span ref={heading} className="ac-xenia-unlock-heading"><style>{toastCss}</style>{t("xeniaAchievementUnlocked")}</span>;
}

async function showXeniaAchievementToast(unlock: XeniaUnlock, isCurrent: () => boolean, mode: Exclude<EmulatorToastMode, "off">): Promise<ToastNotification | undefined> {
  const { toaster } = await import("@decky/api");
  if (mode === "steam") {
    return isCurrent() ? toaster.toast({
      title: t("xeniaAchievementUnlocked"),
      body: formatNativeSteamNumber(unlock.gamerscore) + "G · " + unlock.title,
      duration: durationMs, showToast: true, playSound: true,
    }) : undefined;
  }
  const sound = await callDeckyBackendMethod<string | null>("get_xenia_unlock_chime").catch(() => null);
  if (!isCurrent()) return undefined;
  const hasLocalChime = typeof sound === "string" && /^data:audio\/mpeg;base64,[A-Za-z0-9+/]+={0,2}$/u.test(sound);
  let played = false;
  const playChime = () => {
    if (!hasLocalChime || played || !isCurrent()) return;
    played = true;
    void new Audio(sound).play().catch(() => undefined);
  };
  return toaster.toast({
    title: <XeniaToastHeading playChime={playChime} />,
    body: <span className="ac-xenia-unlock-message"><strong className="ac-xenia-unlock-score">{formatNativeSteamNumber(unlock.gamerscore)}G</strong> · {unlock.title}</span>,
    logo: <span className="ac-xenia-unlock-mark" aria-hidden="true" />,
    className: "ac-xenia-unlock-toast",
    contentClassName: "ac-xenia-unlock-copy",
    duration: durationMs,
    expiration: durationMs + betweenToastsMs,
    showToast: true,
    playSound: !hasLocalChime,
    ...(hasLocalChime ? { sound: 0, eType: silentSteamToastType } : {}),
    showNewIndicator: false,
  });
}

export function startXeniaAchievementToasts(
  appId: number, currentViewer: () => string | undefined, allowFirstSnapshot: boolean,
  mode: Exclude<EmulatorToastMode, "off"> = "ac",
): () => void {
  return startEmulatorAchievementToasts({
    appId, currentViewer, allowFirstSnapshot, providerId: "xenia", readRow: isUnlock,
    load: (viewer, launch) => callDeckyBackendMethod("get_xenia_achievement_toast_progress", {
      appid: String(appId), steamId64: viewer, launch,
    }),
    show: (unlock, isCurrent) => showXeniaAchievementToast(unlock, isCurrent, mode),
  });
}
