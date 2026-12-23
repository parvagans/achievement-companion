import { useEffect, useState } from "react";
import type { ShortcutPlaytime, ShortcutTime } from "./decky-shortcut-playtime";
import { isNativeSteamShortcutOverview } from "./decky-native-steam-achievement-contract";
import { readSteamGamepadMainWindow } from "./decky-native-ra-achievement-controls";
import { nativeAncestors } from "./decky-native-playstation-list-style";
import { formatNativeSteamDate, nativeSteamText as t } from "./native-localization";

export type ShortcutClock = { readonly tracker: ShortcutPlaytime; readonly appId: number };

function duration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  return [hours ? t("durationHours", { count: hours }) : "", minutes % 60 || !hours
    ? t("durationMinutes", { count: minutes % 60 }) : ""].filter(Boolean).join(" ");
}

function recentLabel(time: ShortcutTime) {
  if (time.since === undefined) return t("nativeHeroRecentPlaytime", { time: duration(time.recent) });
  return t("shortcutTrackedSince", { date: formatNativeSteamDate(new Date(time.since), { month: "short", day: "numeric" }),
    time: duration(time.recent) });
}

export function ShortcutPlaytimeText({ tracker, appId, plain = false }: ShortcutClock & { plain?: boolean }) {
  const [time, setTime] = useState<ShortcutTime>();
  useEffect(() => tracker.watch(appId, setTime), [tracker, appId]);
  if (!time) return null;
  const content = <>
    <span>{t("nativeHeroPlaytime", { time: duration(time.total) })}</span>
    {time.recent > 0 && <span>{recentLabel(time)}</span>}
  </>;
  if (!plain) return content;
  return <div data-ac-plain-shortcut-time="" style={{ display: "flex", flexWrap: "wrap", gap: ".75em", fontSize: ".9em" }}>
    <style>{`[data-ac-console-achievement-page] [data-ac-plain-shortcut-time] { display: none !important; }`}</style>
    {content}
  </div>;
}

// Use the active carousel item's Steam app prop and the native playtime submessage.
// No English text matching, Steam store writes or polling while the user scrolls.
function homeSlot(doc: Document) {
  const item = doc.querySelector<HTMLElement>('[role="listitem"][data-id].gpfocuswithin');
  const appId = Number(item?.dataset["id"]);
  if (!item || !Number.isSafeInteger(appId)) return;
  for (const graphic of item.querySelectorAll("svg")) {
    const row = graphic.parentElement?.parentElement;
    const label = row?.lastElementChild;
    if (!row || row.children.length !== 2 || !label || label.childElementCount || !label.textContent) continue;
    const [, owner] = nativeAncestors(row, 2);
    if (isNativeSteamShortcutOverview(owner?.memoizedProps?.["app"], appId) && label.firstChild?.nodeType === 3) {
      return { appId, text: label.firstChild };
    }
  }
  return;
}

export function observeShortcutHome(tracker: ShortcutPlaytime) {
  let disconnect: (() => void) | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  function connect() {
    clearTimeout(retry);
    disconnect?.();
    disconnect = undefined;
    if (!/\/library\/home\/?$/u.test(window.location.pathname)) return;
    const doc = readSteamGamepadMainWindow()?.document;
    const owner = doc?.defaultView;
    if (!doc?.body || !owner) {
      retry = setTimeout(connect, 1000);
      return;
    }
    let current: ReturnType<typeof homeSlot>;
    let release: (() => void) | undefined;
    let frame = 0;
    function update() {
      frame = 0;
      const slot = homeSlot(doc!);
      if (slot?.text === current?.text && slot?.appId === current?.appId) return;
      release?.();
      current = slot;
      if (!slot) return;
      const original = slot.text.nodeValue;
      let rendered: string | undefined;
      const unwatch = tracker.watch(slot.appId, time => {
        if (!time || !slot.text.isConnected) return;
        rendered = time.recent > 0 ? recentLabel(time) : t("nativeHeroPlaytime", { time: duration(time.total) });
        slot.text.nodeValue = rendered;
      });
      release = () => {
        unwatch();
        if (slot.text.nodeValue === rendered) slot.text.nodeValue = original;
      };
    }
    const queue = () => { frame ||= owner.requestAnimationFrame(update); };
    const observer = new owner.MutationObserver(records => {
      if (records.some(record => record.type === "childList" || (record.target as Element).matches?.('[role="listitem"][data-id]'))) queue();
    });
    observer.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    doc.addEventListener("focusin", queue);
    update();
    disconnect = () => {
      observer.disconnect();
      doc.removeEventListener("focusin", queue);
      owner.cancelAnimationFrame(frame);
      release?.();
    };
  }
  const navigation = (window as Window & { navigation?: EventTarget }).navigation;
  navigation?.addEventListener("currententrychange", connect);
  window.addEventListener?.("popstate", connect);
  window.addEventListener?.("pageshow", connect);
  connect();
  return () => {
    clearTimeout(retry);
    disconnect?.();
    navigation?.removeEventListener("currententrychange", connect);
    window.removeEventListener?.("popstate", connect);
    window.removeEventListener?.("pageshow", connect);
  };
}

// Steam wraps render() after the first paint. Identify the class itself, not
// the wrapper or translated label. Keep the existing clock and status panel.
export function findShortcutTimeField(root: HTMLElement, appId: number) {
  for (const icon of root.querySelectorAll("svg")) {
    const field = icon.parentElement?.parentElement;
    const pair = field?.lastElementChild;
    if (!field?.parentElement || pair?.children.length !== 2) continue;
    const [, component] = nativeAncestors(field, 2);
    const overview = component?.memoizedProps?.["overview"] as { appid?: number } | undefined;
    if (overview?.appid === appId && typeof component?.type === "function"
      && String(component.type).includes("nPlaytimeForever") && pair.lastElementChild?.firstChild?.nodeType === 3) {
      return { field, pair, text: pair.lastElementChild.firstChild };
    }
  }
  return;
}

export function observeShortcutGameTime(root: HTMLElement, { tracker, appId }: ShortcutClock) {
  const owner = root.ownerDocument.defaultView;
  if (!owner) return;
  let time: ShortcutTime | undefined;
  let current: ReturnType<typeof findShortcutTimeField>;
  let original: string | null = null;
  let rendered: string | undefined;
  const column = root.ownerDocument.createElement("div");
  column.dataset["acShortcutRecent"] = "";
  const group = root.ownerDocument.createElement("div");
  const label = root.ownerDocument.createElement("div");
  const value = root.ownerDocument.createElement("div");
  group.append(label, value);
  column.append(group);
  const fit = () => {
    const panel = current?.field.parentElement;
    if (!time || !current || !panel) return;
    if (current.text.nodeValue !== rendered) original = current.text.nodeValue;
    rendered = duration(time.total);
    current.text.nodeValue = rendered;
    column.style.display = "";
    if (panel.scrollWidth > panel.clientWidth + 1) {
      column.style.display = "none";
      if (panel.scrollWidth > panel.clientWidth + 1) current.text.nodeValue = original;
    }
  };
  const size = new owner.ResizeObserver(fit);
  function detach() {
    size.disconnect();
    column.remove();
    if (current && current.text.nodeValue === rendered) current.text.nodeValue = original;
    current = undefined;
    rendered = undefined;
  }
  function update() {
    if (!time) return;
    if (!current?.text.isConnected) {
      detach();
      current = findShortcutTimeField(root, appId);
      if (!current) return;
      const { field, pair } = current;
      column.className = field.className;
      group.className = pair.className;
      label.className = pair.children[0]!.className;
      value.className = pair.children[1]!.className;
      size.observe(field.parentElement!);
    }
    if (time.recent > 0) {
      label.textContent = time.since === undefined ? t("shortcutLastTwoWeeks")
        : t("shortcutSince", { date: formatNativeSteamDate(new Date(time.since), { day: "numeric", month: "short" }) });
      value.textContent = duration(time.recent);
      if (!column.isConnected) current.field.after(column);
    } else column.remove();
    fit();
  }
  const observer = new owner.MutationObserver(() => {
    if (!current?.text.isConnected || (time?.recent && !column.isConnected)) update();
  });
  const stop = tracker.watch(appId, next => {
    time = next;
    if (!time) {
      observer.disconnect();
      detach();
      return;
    }
    observer.observe(root, { subtree: true, childList: true });
    update();
  });
  return () => { stop(); observer.disconnect(); detach(); };
}
