import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import type { CSSProperties } from "react";
import {
  DEFAULT_GAME_PAGE_ACHIEVEMENT_BADGE_COLORS,
  type GamePageAchievementBadgeColors,
  type GamePageAchievementBadgeSize,
} from "@core/settings";
import steamIconUrl from "./assets/steam.svg";
import infoIconUrl from "./assets/info.svg";
import playStationIconUrl from "./assets/achievement-badge/playstation.svg";
import ps3IconUrl from "./assets/achievement-badge/ps3.svg";
import ps4IconUrl from "./assets/achievement-badge/ps4.svg";
import ps5IconUrl from "./assets/achievement-badge/ps5.svg";
import gogIconUrl from "./assets/achievement-badge/gog.svg";
import { XBOX_NETWORK_SYMBOL_URL } from "./providers/xbox-network/symbol";
import xbox360IconUrl from "./assets/achievement-badge/xbox-360.svg";
import { DeckyGameStatusIcon } from "./decky-game-status-icon";
import { RETROACHIEVEMENTS_PROVIDER_ICON_SRC } from "./providers/retroachievements/icon";
import type {
  DeckyGamePageAchievementBadgePresentation,
  DeckyGamePageAchievementBadgeProvider,
  DeckyGamePageAchievementBadgeVariant,
} from "./decky-game-page-achievement-badge-presentation";
import {
  resolveDeckyGamePageAchievementBadgePalette,
} from "./decky-game-page-achievement-badge-colors";

export const GAME_PAGE_BADGE_DIMENSIONS = {
  dial: {
    small: { width: 192, height: 58 }, medium: { width: 218, height: 66 }, large: { width: 244, height: 74 },
  },
  bar: {
    small: { width: 232, height: 58 }, medium: { width: 264, height: 66 }, large: { width: 296, height: 74 },
  },
} as const;
const badgeSizes = {
  small: { count: 19, icon: 13 }, medium: { count: 22, icon: 15 }, large: { count: 25, icon: 17 },
};

export function resolveDeckyGamePageAchievementBadgeProviderIconUrl(
  provider: DeckyGamePageAchievementBadgeProvider | undefined,
  variant?: DeckyGamePageAchievementBadgeVariant,
): string {
  if (variant === "loading" || provider === undefined) return infoIconUrl;
  if (provider === "rpcs3" || provider === "ps3") return ps3IconUrl;
  if (provider === "shadps4" || provider === "ps4") return ps4IconUrl;
  if (provider === "ps5") return ps5IconUrl;
  if (provider === "psn") return playStationIconUrl;
  if (provider === "gog") return gogIconUrl;
  if (provider === "xenia") return xbox360IconUrl;
  if (provider === "xbox-network") return XBOX_NETWORK_SYMBOL_URL;
  return provider === "steam" ? steamIconUrl : RETROACHIEVEMENTS_PROVIDER_ICON_SRC;
}

function statusEmblem(variant: DeckyGamePageAchievementBadgeVariant, size: number, color: string) {
  if (variant === "perfected" || variant === "mastered") {
    return <span data-ac-game-page-badge-status-icon="crown-laurel"><DeckyGameStatusIcon kind={variant} size={size} color={color} accentColor={color} /></span>;
  }

  if (variant === "beaten") {
    return <span data-ac-game-page-badge-status-icon="flag"><DeckyGameStatusIcon kind="beaten" size={size} color={color} /></span>;
  }

  return null;
}

function dialPath(width: number, height: number) {
  const edge = 2.25;
  const half = height / 2;
  const radius = half - edge;
  const right = width - half;
  const bottom = height - edge;
  return `M${width / 2} ${edge}H${right}A${radius} ${radius} 0 0 1 ${right} ${bottom}H${half}A${radius} ${radius} 0 0 1 ${half} ${edge}H${width / 2}`;
}

export function DeckyGamePageAchievementBadgeVisual({ presentation, colors = DEFAULT_GAME_PAGE_ACHIEVEMENT_BADGE_COLORS,
  focused = false, size = "large", badgeStyle = "dial" }: {
  readonly presentation: DeckyGamePageAchievementBadgePresentation;
  readonly colors?: GamePageAchievementBadgeColors | undefined;
  readonly focused?: boolean | undefined;
  readonly size?: GamePageAchievementBadgeSize | undefined;
  readonly badgeStyle?: "dial" | "bar";
}): JSX.Element {
  const { provider, variant, statusLabel, countLabel } = presentation;
  const { count, icon } = badgeSizes[size];
  const bar = badgeStyle === "bar";
  const { width, height } = GAME_PAGE_BADGE_DIMENSIONS[bar ? "bar" : "dial"][size];
  const loading = variant === "loading";
  const progress = loading ? 18 : Math.min(1, Math.max(0, presentation.progress)) * 100;
  const palette = resolveDeckyGamePageAchievementBadgePalette(variant, colors);
  const ratio = loading ? 1 : provider === "xenia" ? 6.3 : provider === "ps3" || provider === "rpcs3" ? 4.7
    : provider === "ps4" || provider === "shadps4" ? 4.8 : provider === "ps5" ? 4.6 : 1;
  const tile = height - (bar ? 14 : 8);
  const slot = Math.round(tile * (ratio === 1 ? 1 : Math.min(2.3, Math.max(1.6, ratio * .45))));
  const wide = slot > tile;
  const countSize = bar ? count - 3 : count;
  const separator = countLabel.indexOf(" / ");
  const square = Math.round(tile * (bar ? .72 : .6));
  const track = dialPath(slot, tile);
  const shell: CSSProperties = {
    display: "inline-flex", alignItems: "center", height, minWidth: width + slot - tile,
    width: "max-content", whiteSpace: "nowrap", boxSizing: "border-box", overflow: "hidden",
    gap: 10, borderRadius: bar ? 12 : height / 2, padding: bar ? "0 12px 0 7px" : `0 ${Math.round(height * .34)}px 0 4px`,
    fontFamily: '"Motiva Sans", Arial, sans-serif', color: "white",
    background: `linear-gradient(180deg,#ffffff1a,transparent 46%),linear-gradient(100deg,${palette.surfaceDeep} 45%,${palette.surface})`,
    boxShadow: focused ? `inset 0 0 0 2px #fff, inset 0 0 18px ${palette.glow}`
      : `inset 0 0 0 1px ${palette.accent}99, inset 0 1px 0 #ffffff47`,
  };
  return <span aria-hidden="true" className="ac-gpb" data-ac-game-page-badge-variant={variant} data-ac-game-page-badge-size={size}
    data-ac-badge-style={badgeStyle} style={shell}>
    <span data-wide={wide ? "" : undefined} style={{ position: "relative", display: "grid", placeItems: "center",
      flex: "none", height: tile, width: slot, borderRadius: bar ? 8 : tile / 2, background: bar ? "#050a12b8" : "#050a12d9",
      boxShadow: bar ? `inset 0 -3px 0 ${palette.accent}` : undefined }}>
      {!bar && <svg viewBox={`0 0 ${slot} ${tile}`} width={slot} height={tile} style={{ position: "absolute", inset: 0 }}
        fill="none" strokeWidth={4.5}>
        <path d={track} stroke="#ffffff26" />
        {progress > 0 && <path className={loading ? "ac-gpb__run" : undefined} d={track} pathLength={100}
          stroke={palette.accent} strokeLinecap={progress < 100 ? "round" : "butt"} strokeDasharray={`${progress} ${100 - progress}`} />}
      </svg>}
      <img alt="" src={resolveDeckyGamePageAchievementBadgeProviderIconUrl(provider, variant)} data-ac-game-page-badge-provider-icon={loading ? "info" : provider}
        style={{ position: "relative", display: "block", objectFit: "contain", width: wide ? slot - (bar ? 12 : 20) : square,
          height: wide ? Math.round(tile * (bar ? .64 : .5)) : square,
          filter: !loading && provider === "retroachievements" ? undefined : "brightness(0) invert(1)" }} />
    </span>
    <span style={{ display: "flex", flexDirection: "column", gap: 8, flex: "1 0 auto" }}>
      <span style={{ display: "flex", flexDirection: bar ? "row" : "column", alignItems: bar ? "flex-end" : "flex-start",
        justifyContent: "space-between", gap: bar ? 8 : 5 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13, fontWeight: 800, lineHeight: 1,
          letterSpacing: ".06em", color: palette.accentBright }}>{presentation.almost
            ? <DeckyQamDesignIcon name="target" size="sm" />
            : statusEmblem(variant, icon + 5, palette.accentBright)}{statusLabel}</span>
        <span style={{ fontSize: countSize, fontWeight: 700, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>
          {separator < 0 ? countLabel : <>{countLabel.slice(0, separator)}<span style={{
            fontSize: Math.max(13, Math.round(countSize * .68)), fontWeight: 600, color: "#ffffffb0",
          }}>{countLabel.slice(separator)}</span></>}
        </span>
      </span>
      {bar && <span style={{ display: "block", height: 6, borderRadius: 3, overflow: "hidden", background: "#ffffff26" }}>
        <span style={{ display: "block", height: "100%", width: progress + "%",
          background: `linear-gradient(90deg,${palette.accent},${palette.accentBright})` }} />
      </span>}
    </span>
  </span>;
}
