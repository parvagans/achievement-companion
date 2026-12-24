import { Focusable } from "@decky/ui";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import type { DeckyCompactUpNextFocusTargetProps } from "./decky-compact-up-next-card";
import { steamMilestoneArt, type GameMilestoneEntry } from "./decky-steam-game-milestones";
import { useLayoutEffect, useState, useRef, useSyncExternalStore } from "react";
import { milestoneEnabled, currentStreak, milestoneRevision, milestoneWeek, readMilestones, subscribeMilestones,
  type MilestoneKind, type MilestoneState } from "./decky-milestones";
import { milestonePaths, milestoneColors, milestoneTitle } from "./decky-milestone-labels";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { nativeSteamText as t, nativeSteamTrophyGrade, readNativeSteamLocale } from "./native-localization";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { DeckyModalScroll } from "./decky-modal-scroll";

export function Mark({ kind, art, size = 34, game = false }: { game?: boolean; kind: MilestoneKind; art?: string | undefined; size?: number }) {
  const [failed, setFailed] = useState<string>();
  // Game summaries already validate each provider's live artwork. Saved and
  // imported history always goes through the narrower persisted-art allowlist.
  const source = game ? art : steamMilestoneArt(art);
  if (source && source !== failed) return <img alt="" src={source} width={size} height={size}
    style={{ flexShrink: 0, borderRadius: 4, objectFit: "cover" }} onError={() => setFailed(source)} />;
  return <svg width={size} height={size} viewBox="0 0 24 24" fill={milestoneColors[kind]} aria-hidden style={{ flexShrink: 0 }}>
    <path d={milestonePaths[kind]} fillRule="evenodd" stroke="#181838" strokeWidth=".6" />
    {kind === "streak" && <path d="M12 12Q6 21 12 22Q18 20 12 12" fill="white" />}
  </svg>;
}

export function MilestoneGate({ children }: { children: React.ReactNode }) {
  return useSyncExternalStore(subscribeMilestones, milestoneEnabled, milestoneEnabled) ? <>{children}</> : null;
}

export function MilestoneCard({ state }: { state: MilestoneState }) {
  const now = new Date();
  const run = currentStreak(state, +now);
  const done = state.week === milestoneWeek(+now);
  const count = state.weekly?.week === milestoneWeek(+now) ? state.weekly.unlocks : 0;
  const locale = readNativeSteamLocale();
  const weekStart = now.getDate() - (now.getDay() + 6) % 7;
  const offset = Math.min(3, Math.max(0, run - Number(done)));
  return <div style={{ textAlign: "left", padding: 12, borderRadius: 12, color: "#f6f7ff", fontSize: 13,
    background: "linear-gradient(135deg,#192c49,#362759 70%,#1d1b3c)", border: "1px solid #ba9aff88" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <Mark kind="streak" />
      <div><b style={{ color: "#dfceff" }}>{t("mileStreak")}</b>
        <div style={{ fontSize: 17, fontWeight: 750 }}>{t("mileWeeks", { count: run })}</div></div>
    </div>
    <div style={{ display: "flex", gap: 5, marginBlock: 10 }}>
      {[0, 1, 2, 3].map(index => {
        const date = new Date(now.getFullYear(), now.getMonth(), weekStart + (index - offset) * 7);
        const filled = index < offset + Number(done);
        return <span key={index} style={{ flex: 1, textAlign: "center", paddingTop: 4, color: filled ? "white" : "#c4bfd9",
          borderTop: "5px solid " + (filled ? "#bc94ff" : "#ffffff26") }}>
          {date.toLocaleDateString(locale, { day: "numeric", month: "numeric" })}
        </span>;
      })}
    </div>
    {!done && <strong style={{ display: "block", marginBottom: 4 }}>{t("mileProgress", { count: Math.min(count, 5) })}</strong>}
    <div>{t(done ? "mileDone" : "mileGoal")}</div>
    <div style={{ marginTop: 8, color: "#e5d6ff" }}>{t("mileBest", { count: state.record })} · {t("mileTracked", { count: state.tracked })}</div>
  </div>;
}

function MilestoneDetail({ row, game }: { row: GameMilestoneEntry; game: boolean }) {
  const locale = readNativeSteamLocale();
  const trophy = ["psn", "rpcs3", "shadps4"].includes(row.provider);
  const rare = row.kind === "rare" || row.kind === "ultra";
  // Steam's card can count only the base game, while its history also
  // includes DLC. A historical count doesn't imply a fixed set size.
  const progress = game && row.unlocksToDate;
  const rate = row.rate && row.rate > 0 && row.rate <= 100 ? row.rate : undefined;
  const facts: string[] = [];
  if (game && row.grade) facts.push(nativeSteamTrophyGrade(row.grade));
  if (game && row.gamerscore !== undefined) facts.push(row.gamerscore.toLocaleString(locale) + " G");
  if (progress) facts.push(t("mileProgressAt", { count: progress.toLocaleString(locale) }));
  if (rate !== undefined) {
    const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 3 });
    facts.push(t("milePlayerRate", { rate: rate < .001 ? "<" + percent.format(.00001) : percent.format(rate / 100) }));
  }
  let reason: string | undefined;
  if (row.completed) {
    const minutes = game && row.elapsedMs ? Math.floor(row.elapsedMs / 60000) : 0;
    const time = [
      minutes >= 1440 && t("durationDays", { count: Math.floor(minutes / 1440) }),
      minutes % 1440 >= 60 && t("durationHours", { count: Math.floor(minutes / 60) % 24 }),
      minutes < 1440 && minutes % 60 > 0 && t("durationMinutes", { count: minutes % 60 }),
    ].filter(Boolean).join(" ");
    reason = time ? t("mileFinishTime", { time }) : t("mileFinalHelp");
  } else if (row.kind === "streak") reason = t(rate && rate < 10 ? "mileStreakRare" : "mileStreakFive");
  else if (row.kind === "personal") reason = t("milePersonalReason");
  else if (rare && !rate) reason = t(row.kind === "ultra" ? "mileUltraHelp" : "mileRareHelp");
  else if (row.kind === "first" && (!progress || !row.description)) reason = t("mileFirstReason");

  return <div style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere", lineHeight: 1.35 }}>
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "2px 12px" }}>
      <b style={{ color: milestoneColors[row.kind] }}>{milestoneTitle(row, undefined, trophy)}</b>
      <time style={{ color: "#b1cee3", fontSize: 13 }}>{new Date(row.at).toLocaleString(locale,
        { dateStyle: "medium", timeStyle: "short" })}</time>
    </div>
    <div style={{ fontSize: 17, fontWeight: 700, marginTop: 2 }}>{row.title}</div>
    {!game && <div style={{ color: "#b1cee3" }}>{row.game || row.provider}</div>}
    {game && row.description && <div style={{ marginTop: 3 }}>{row.description}</div>}
    {reason && <div style={{ marginTop: 3 }}>{reason}</div>}
    {facts.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 7 }}>
      {facts.map(fact => <span key={fact} style={{ borderRadius: 4, padding: "2px 7px", fontSize: 13,
        background: "#ffffff15", color: "#d8efff", fontVariantNumeric: "tabular-nums" }}>{fact}</span>)}
    </div>}
  </div>;
}

export function MilestoneHistory({ state, game = false }: { state: MilestoneState; game?: boolean }) {
  const first = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => requestDeckySteamGamepadFocusAfterMount(first.current), []);
  const rows = state.recent;
  return <DeckyModalScroll kind="achievement-details">
    <style>{`
      [data-ac-mile-row] { border-radius: 10px; margin: 4px; scroll-margin-block: 6px; }
      [data-ac-mile-row]:is(.gpfocus,:focus-visible) { outline: 2px solid #fff; outline-offset: 1px; }
    `}</style>
    {game && !rows.length && <Focusable ref={first} preferredFocus noFocusRing tabIndex={0} role="group"
      data-ac-mile-row="" {...{ focusable: true }} style={{ padding: 12 }}>{t("mileNone")}</Focusable>}
    {!game && <Focusable ref={first} preferredFocus noFocusRing tabIndex={0} role="group" data-ac-mile-row=""
      {...{ focusable: true }} aria-label={t("mileStreak")}>
      <MilestoneCard state={state} />
      {!rows.length && <div style={{ padding: 10, fontSize: 14 }}>{t("mileEmpty")}</div>}
    </Focusable>}
    {!game && rows.length > 0 && <h3>{t("mileRecent")}</h3>}
    {rows.map((row, i) => <Focusable key={i} ref={game && !i ? first : undefined} preferredFocus={game && !i}
      tabIndex={0} role="group" noFocusRing data-ac-mile-row="" {...{ focusable: true }}
      style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: 12, marginBottom: 8,
        background: "linear-gradient(110deg,#133852,#112739)", fontSize: 14 }}>
      <Mark kind={row.kind} art={row.art} size={52} game={game} />
      <MilestoneDetail row={row} game={game} />
    </Focusable>)}
  </DeckyModalScroll>;
}

export function openMilestoneHistory(sample?: MilestoneState, onClose?: () => void, gameTitle?: string) {
  openDeckyStandardModal({
    title: gameTitle ?? (sample ? t("milePreview", { name: t("milestones") }) : t("mileHistory")), closeLabel: t("close"),
    viewportSafe: true, fitSteamContent: true, preserveCompactSession: true, stabilizeCloseFocus: true,
    ...(onClose ? { onClose } : {}),
    renderContent: () => <MilestoneHistory state={sample ?? readMilestones(readDeckySteamShortcutViewer())} game={!!gameTitle} />,
  });
}

export function DeckyMilestoneStats({ targetProps, onCancel }: {
  targetProps: DeckyCompactUpNextFocusTargetProps; onCancel: () => void;
}) {
  useSyncExternalStore(subscribeMilestones, milestoneRevision);
  if (!milestoneEnabled()) return null;
  const state = readMilestones(readDeckySteamShortcutViewer());
  const focus = (element: HTMLElement) => {
    // When returning from the summaries, bring the weekly progress back into view with its button.
    element.parentElement?.scrollIntoView({ block: "center", inline: "nearest" });
    targetProps.onFocused(element);
  };
  const open = (element: HTMLElement) => {
    targetProps.onActivated(element);
    openMilestoneHistory(undefined, () => requestDeckySteamGamepadFocusAfterMount(element));
  };
  return <section>
    <style>{`
      [data-ac-mile-open] {
        display: flex; justify-content: space-between; align-items: center; cursor: pointer;
        margin-top: 6px; padding: 9px 12px; min-height: 40px; box-sizing: border-box;
        border-radius: 10px; font-size: 14px; font-weight: 650; color: #fff; background: #493375;
      }
      [data-ac-mile-open]:is(.gpfocus,:focus-visible) { color: #162631; background: white; }
    `}</style>
    <MilestoneCard state={state} />
    <Focusable role="button" aria-label={t("mileHistory")} tabIndex={0} noFocusRing data-ac-mile-open=""
      {...{ focusable: true }} ref={targetProps.elementRef} preferredFocus={targetProps.preferredFocus}
      onFocus={event => focus(event.currentTarget)}
      onGamepadFocus={event => focus(event.currentTarget as HTMLElement)}
      onClick={event => open(event.currentTarget)} onActivate={event => open(event.currentTarget as HTMLElement)}
      onCancel={onCancel} onOKActionDescription={t("mileHistory")}>
      {t("mileHistory")} <DeckyQamDesignIcon name="chevron-right" size="sm" />
    </Focusable>
  </section>;
}
