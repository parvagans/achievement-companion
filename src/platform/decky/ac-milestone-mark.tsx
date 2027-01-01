import { type CSSProperties, useState } from "react";
import { MilestoneSymbol } from "./ac-milestone-symbol";
import { milestoneSymbols, type MarkKind } from "./decky-milestone-labels";
import { steamMilestoneArt } from "./decky-steam-game-milestones";
import { readNativeSteamLocale } from "./native-localization";

function medalPlate(kind: MarkKind, rate?: number, count?: number) {
  const locale = readNativeSteamLocale();
  if (kind === "completed") return new Intl.NumberFormat(locale, { style: "percent" }).format(1);
  if ((kind === "rare" || kind === "ultra") && rate && rate > 0 && rate <= 100) {
    const digits = rate < 1 ? 2 : 1;
    const format = new Intl.NumberFormat(locale, {
      style: "percent", minimumFractionDigits: digits, maximumFractionDigits: digits,
    });
    return rate < .01 ? "<" + format.format(.0001) : format.format(rate / 100);
  }
  if (kind === "personal" && count) return count.toLocaleString(locale);
  if (kind === "streak" && count && count > 1) return "\u00d7" + count.toLocaleString(locale);
  return undefined;
}

export function Mark({ kind, art, size = 44, game = false, rate, count, onArtError }: {
  game?: boolean; kind: MarkKind; art?: string | undefined; size?: number;
  rate?: number | undefined; count?: number; onArtError?: () => void;
}) {
  const [failed, setFailed] = useState<string>();
  // Game summaries and event awards supply provider-validated art. Saved history keeps its allowlist.
  const source = game ? art : steamMilestoneArt(art);
  const image = source && source !== failed ? source : undefined;
  const plate = size >= 52 ? medalPlate(kind, rate, count) : undefined;
  const badge = Math.max(18, 2 * Math.round(size * .2));
  const style = { "--mk": milestoneSymbols[kind].color, "--ms": size + "px" } as CSSProperties;
  return <span aria-hidden="true" className="ac-medal" style={style} data-kind={kind}
    data-art={image ? "" : undefined} data-plate={plate ? "" : undefined} data-small={size < 40 ? "" : undefined}>
    {kind === "ultra" && <svg className="ac-medal__rays" viewBox="-64 -64 128 128">
      {(plate ? [0, 180, 240, 300] : [0, 60, 120, 180, 240, 300]).map(angle =>
        <line key={angle} x1={49} x2={60} y1={0} y2={0} transform={"rotate(" + angle + ")"} />)}
    </svg>}
    <span className="ac-medal__rim"><span className="ac-medal__face">
      {image ? <img src={image} alt="" onError={() => { setFailed(image); onArtError?.(); }} />
        : <MilestoneSymbol kind={kind} size={Math.round(size * .58)} />}
    </span></span>
    {image && size >= 30 && <span className="ac-medal__badge" style={{ width: badge, height: badge }}>
      <MilestoneSymbol kind={kind} size={badge - 6} />
    </span>}
    {plate && <span className="ac-medal__plate">{plate}</span>}
  </span>;
}
