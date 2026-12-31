import { sprintLabels } from "./ac-sprint-labels";
import { readNativeSteamLocale } from "./native-localization";

export function WeekendSprintBadge() {
  const name = sprintLabels[readNativeSteamLocale()].badge;
  return <span aria-label={name} title={name} style={{
    display: "inline-flex", maxWidth: "100%", padding: "2px 7px", borderRadius: 5,
    color: "#ffe5ab", background: "#694716", fontSize: ".8em", lineHeight: 1.3,
  }}>{name}</span>;
}
