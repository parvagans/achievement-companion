import { Focusable } from "@decky/ui";
import { useEffect, useState } from "react";
import { createCloudProgressCache } from "./ac-cloud-progress-cache";
import { watchCloudScore } from "./ac-cloud-score-refresh";
import { sprintLabels } from "./ac-sprint-labels";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { nativeSteamText as t, readNativeSteamLocale } from "./native-localization";

type Sprint = {
  startsAt: number; endsAt: number; nextStartsAt: number; now: number; target: number;
  unlocks: number; communityUnlocks: number; players: number; finishers: number;
};

const remaining = (sprint: Sprint) => (sprint.now < sprint.endsAt ? sprint.endsAt : sprint.nextStartsAt) - sprint.now;
const sprintCache = createCloudProgressCache<Sprint>(sprint => Math.max(0, Math.min(60_000, remaining(sprint))));

function validSprint(value: (Partial<Sprint> & { ok?: boolean }) | undefined): value is Sprint & { ok: true } {
  if (value?.ok !== true) return false;
  const { startsAt, endsAt, nextStartsAt, now, target, unlocks, communityUnlocks, players, finishers } = value;
  return [startsAt, endsAt, nextStartsAt, now, target, unlocks, communityUnlocks, players, finishers]
    .every(n => typeof n === "number" && Number.isSafeInteger(n) && n >= 0)
    && startsAt! <= now! && startsAt! < endsAt! && endsAt! < nextStartsAt! && now! < nextStartsAt!
    && target! > 0 && finishers! <= players! && players! <= communityUnlocks!;
}

export function WeekendSprintView({ viewer }: { viewer: string }) {
  const locale = readNativeSteamLocale();
  const labels = sprintLabels[locale];
  const [response, setSprint] = useState<{ viewer: string; sprint: Sprint }>();
  const sprint = response?.viewer === viewer ? response.sprint : sprintCache.peek(viewer);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => watchCloudScore(viewer, async (active, initial) => {
    try {
      if (!initial) sprintCache.invalidate(viewer);
      const result = await sprintCache.read(viewer, async () => {
        const value = await callDeckyBackendMethod<Sprint & { ok: boolean }>(
          "ac_cloud_request", "sprint", viewer, { action: "read" },
        );
        if (!validSprint(value) || readDeckySteamShortcutViewer() !== viewer) throw new Error("Invalid sprint response");
        return value;
      });
      if (!active() || readDeckySteamShortcutViewer() !== viewer) return;
      setSprint({ viewer, sprint: result });
      setError(false);
      return sprintCache.timeLeft(viewer);
    } catch {
      if (active()) setError(true);
      return 60_000;
    }
  }), [attempt, viewer]);

  const date = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: "UTC" });
  const number = new Intl.NumberFormat(locale);
  const finished = sprint && sprint.unlocks >= sprint.target;
  const ended = sprint && sprint.now >= sprint.endsAt;
  const retry = () => { sprintCache.invalidate(viewer); setError(false); setAttempt(value => value + 1); };

  return <div className="ac-community-week">
    <h3 style={{ margin: 0 }}>{labels.title}</h3>
    <p style={{ margin: 0 }}>{labels.goal}</p>
    {error && <Focusable role="button" className="ac-community-switch" tabIndex={0} data-ac-sprint-focus
      onActivate={retry} onClick={retry} onOKActionDescription={t("qamGamesRetry")}>
      {labels.unavailable}<b>{t("qamGamesRetry")}</b>
    </Focusable>}
    {!sprint && !error && <div role="status">{t("qamChecking")}</div>}
    {sprint && <>
      <small>{ended ? labels.ended : labels.active} · {date.format(sprint.startsAt)} – {date.format(sprint.endsAt - 1)} UTC</small>
      <Focusable role="group" tabIndex={0} noFocusRing {...{ focusable: true }} data-ac-sprint-focus className="ac-community-goal">
        <span>{labels.progress}</span><b>{number.format(sprint.unlocks)} / {number.format(sprint.target)}</b>
        <progress value={Math.min(sprint.unlocks, sprint.target)} max={sprint.target} aria-label={labels.progress} />
        {finished && <small>{labels.earned}</small>}
      </Focusable>
      <Focusable role="group" tabIndex={0} noFocusRing {...{ focusable: true }} className="ac-community-goal">
        <span>{labels.community}</span><b>{number.format(sprint.communityUnlocks)}</b>
        <span>{labels.players}</span><b>{number.format(sprint.players)}</b>
        <span>{labels.finishers}</span><b>{number.format(sprint.finishers)}</b>
        {ended && <small style={{ gridColumn: "1 / -1" }}>{labels.next} · {date.format(sprint.nextStartsAt)} UTC</small>}
      </Focusable>
    </>}
  </div>;
}
