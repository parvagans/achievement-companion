import { Focusable } from "@decky/ui";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import type { DeckyCompactUpNextFocusTargetProps } from "./decky-compact-up-next-card";
import { steamMilestoneArt } from "./decky-steam-game-milestones";
import { useLayoutEffect, useState, useRef, useSyncExternalStore } from "react";
import { milestoneEnabled, currentStreak, milestoneRevision, milestoneWeek, readMilestones, subscribeMilestones,
  type MilestoneKind, type MilestoneState } from "./decky-milestones";
import { milestonePaths, milestoneColors, milestoneTitle } from "./decky-milestone-labels";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { nativeSteamText as t, readNativeSteamLocale } from "./native-localization";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { DeckyModalScroll } from "./decky-modal-scroll";

export function Mark({ kind, art, size = 34 }: { kind: MilestoneKind; art?: string | undefined; size?: number }) {
  const [failed, setFailed] = useState<string>();
  const source = steamMilestoneArt(art);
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
      style={{ display: "flex", alignItems: "center", gap: 10, padding: 10, marginBottom: 8,
        background: "linear-gradient(110deg,#133852,#112739)", fontSize: 14 }}>
      <Mark kind={row.kind} art={row.art} size={44} />
      <div style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
        <b style={{ color: milestoneColors[row.kind] }}>{milestoneTitle(row, row.rate, ["psn", "rpcs3", "shadps4"].includes(row.provider))}</b>
        <div>{row.title}</div>
        <div style={{ color: "#b1cee3" }}>{!game && (row.game || row.provider) + " · "}
          {new Date(row.at).toLocaleString(readNativeSteamLocale(), { dateStyle: "medium", timeStyle: "short" })}</div>
      </div>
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
