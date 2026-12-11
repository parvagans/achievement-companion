import type { ReactNode } from "react";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";

export function DeckyAchievementLoadingMark({ title, syncing = false, detail, children }: {
  readonly title: string;
  readonly syncing?: boolean;
  readonly detail?: string | undefined;
  readonly children?: ReactNode;
}): JSX.Element {
  return <div data-ac-qam-loading-mark role="status">
    <div data-ac-qam-loading-emblem aria-hidden="true">
      <svg data-ac-qam-loading-ring viewBox="0 0 120 120" focusable="false">
        {[0, 1, 2, 3].map(arc => <circle key={arc} cx="60" cy="60" r="50" strokeDashoffset={-78.54 * arc} />)}
      </svg>
      <span data-ac-qam-loading-core><DeckyQamDesignIcon name={syncing ? "refresh-cw" : "trophy"} size="lg" /></span>
    </div>
    <div data-ac-qam-loading-copy>
      <strong>{title}</strong>
      {detail !== undefined && <p>{detail}</p>}
    </div>
    {children}
  </div>;
}
