import { almostBadge } from "../../decky-game-page-achievement-badge-presentation";
import { createEmulatorSetupNotice } from "../ac-emulator-setup-notice";
import { nativeSteamText as t, readNativeSteamLocale } from "../../native-localization";
import { Navigation } from "@decky/ui";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { DeckyGamePageAchievementBadgePresentation } from "../../decky-game-page-achievement-badge-presentation";
import { buildDeckyNativeSteamAchievementsRoute } from "../../decky-game-page-achievement-route";
import { requestDeckySteamGamepadFocusAfterMount } from "../../decky-steam-gamepad-focus";
import { loadDeckyShadPs4NativeProjection, type DeckyShadPs4NativeProjection } from "./native-projection";

interface LibraryScope {
  readonly appId: number;
  readonly identity: string;
  readonly viewer: string;
  readonly isCurrent: () => boolean;
}

type LibrarySnapshot = DeckyShadPs4NativeProjection | "pending" | "unavailable" | "needs-initialization";
interface LibraryEntry extends LibraryScope {
  snapshot: LibrarySnapshot;
}

let current: LibraryEntry | undefined;
const listeners = new Set<() => void>();
let notificationQueued = false;

function notify(): void {
  if (notificationQueued) return;
  notificationQueued = true;
  queueMicrotask(() => {
    notificationQueued = false;
    for (const listener of listeners) listener();
  });
}

export function subscribeDeckyShadPs4LibraryProjection(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function readSnapshot(appId: number): LibrarySnapshot | undefined {
  return current?.appId === appId && current.isCurrent() ? current.snapshot : undefined;
}

export function readDeckyShadPs4LibraryProjection(appId: number): DeckyShadPs4NativeProjection | undefined {
  const snapshot = readSnapshot(appId);
  return typeof snapshot === "object" ? snapshot : undefined;
}

export function clearDeckyShadPs4LibraryProjection(): void {
  if (current === undefined) return;
  current = undefined;
  notify();
}

export function loadDeckyShadPs4LibraryProjection(
  scope: LibraryScope,
  onReady: (projection: DeckyShadPs4NativeProjection) => void,
  preparedProjection?: DeckyShadPs4NativeProjection,
  hydratePrepared?: () => Promise<DeckyShadPs4NativeProjection | undefined>,
): void {
  if (preparedProjection !== undefined && !scope.isCurrent()) return;
  if (current?.appId === scope.appId && current.identity === scope.identity
    && current.viewer === scope.viewer && current.isCurrent()
    && (preparedProjection === undefined || typeof current.snapshot === "object")) return;
  const entry: LibraryEntry = { ...scope, snapshot: preparedProjection ?? "pending" };
  current = entry;
  notify();
  if (preparedProjection !== undefined) {
    queueMicrotask(async () => {
      if (current !== entry || !entry.isCurrent()) return;
      onReady(preparedProjection);
      if (hydratePrepared === undefined) return;
      const projection = await Promise.resolve().then(hydratePrepared).catch(() => undefined);
      if (current !== entry || !entry.isCurrent() || projection?.titleId !== preparedProjection.titleId) return;
      entry.snapshot = projection;
      notify();
      onReady(projection);
    });
    return;
  }
  let needsInitialization = false;
  void loadDeckyShadPs4NativeProjection(scope.appId, scope.viewer, () => {
    needsInitialization = true;
  }).then((projection) => {
    if (entry !== current) return;
    if (!entry.isCurrent()) {
      clearDeckyShadPs4LibraryProjection();
      return;
    }
    entry.snapshot = projection ?? (needsInitialization ? "needs-initialization" : "unavailable");
    notify();
    if (projection !== undefined) onReady(projection);
  });
}

/** Steam launch options identify candidates only. The backend verifies shortcut metadata and trophy ownership. */
export function isDeckyShadPs4ShortcutCandidate(details: {
  readonly strShortcutExe?: string;
  readonly strShortcutLaunchOptions?: string;
}): boolean {
  const executable = firstToken(details.strShortcutExe ?? "");
  if (executable === undefined) return false;
  const isEmuDeckLauncher = (path: string) => path.startsWith("/") && path.endsWith("/Emulation/tools/launchers/shadps4.sh");
  const basename = executable.value.slice(executable.value.lastIndexOf("/") + 1);
  const isDirectLauncher = executable.value.startsWith("/")
    && (basename.toLowerCase() === "shadps4"
      || /^shadps4(?:qtlauncher)?(?:-qt)?(?:-[a-z0-9_.-]+)?\.appimage$/iu.test(basename));
  if (isEmuDeckLauncher(executable.value) || isDirectLauncher) return true;
  if (executable.value !== "/bin/bash" && executable.value !== "/usr/bin/bash") return false;
  const script = firstToken(`${executable.remaining} ${details.strShortcutLaunchOptions ?? ""}`);
  return script !== undefined && isEmuDeckLauncher(script.value);
}

function firstToken(command: string): { readonly value: string; readonly remaining: string } | undefined {
  const match = /^\s*(?:"([^"]+)"|'([^']+)'|([^\s"']+))(?=\s|$)/u.exec(command);
  const value = match?.[1] ?? match?.[2] ?? match?.[3];
  return match === null || value === undefined ? undefined : { value, remaining: command.slice(match[0].length) };
}

const loadingPresentation = (): DeckyGamePageAchievementBadgePresentation => ({
  ariaLabel: t("shadps4Check"),
  variant: "loading",
  statusLabel: t("badgeWait"),
  countLabel: "-- / --",
  progress: 0.18,
});

export function resolveDeckyShadPs4LibraryBadgePresentation(
  projection: DeckyShadPs4NativeProjection,
): DeckyGamePageAchievementBadgePresentation {
  const { nAchieved, nTotal } = projection.model;
  const completed = nAchieved === nTotal;
  const left = projection.platinumEarned ? undefined : almostBadge(nAchieved, nTotal);
  const statusLabel = left?.label ?? t(projection.platinumEarned ? "badgePlatinum" : completed ? "badgeComplete" : "badgeProgress");
  const accessibleStatus = left?.text ?? t(projection.platinumEarned ? "platinumEarned" : completed ? "trophiesEarned" : "inProgress");
  return {
    ariaLabel: t("shadps4Trophies", { title: projection.title, earned: nAchieved, total: nTotal, status: accessibleStatus }),
    provider: "shadps4",
    variant: projection.platinumEarned || completed ? "perfected" : "in-progress",
    statusLabel,
    ...(left && { almost: true }),
    countLabel: `${nAchieved} / ${nTotal}`,
    progress: nAchieved / nTotal,
  };
}

export const renderShadPs4SetupNotice = createEmulatorSetupNotice(useDeckyShadPs4LibraryBadge);

export function useDeckyShadPs4LibraryBadge(appId: string) {
  const read = useCallback(() => readSnapshot(Number(appId)), [appId]);
  const snapshot = useSyncExternalStore(subscribeDeckyShadPs4LibraryProjection, read, () => undefined);
  const locale = readNativeSteamLocale();
  return useMemo(() => {
    if (snapshot === undefined) return undefined;
    if (typeof snapshot === "object") {
      return { presentation: resolveDeckyShadPs4LibraryBadgePresentation(snapshot), ready: true };
    }
    if (snapshot === "needs-initialization") {
      return { presentation: undefined, ready: false, setupNotice: t("shadps4Initialize") };
    }
    return { presentation: snapshot === "pending" ? loadingPresentation() : undefined, ready: false };
  }, [snapshot, locale]);
}

let returnFocusToApp: string | undefined;

export function openDeckyShadPs4LibraryTrophies(appId: string): string | undefined {
  const normalizedAppId = Number(appId);
  if (readDeckyShadPs4LibraryProjection(normalizedAppId) === undefined) return undefined;
  const route = buildDeckyNativeSteamAchievementsRoute(normalizedAppId);
  returnFocusToApp = appId;
  try {
    Navigation.Navigate(route);
  } catch (error) {
    clearDeckyShadPs4LibraryBadgeFocus();
    throw error;
  }
  return route;
}

export function restoreDeckyShadPs4LibraryBadgeFocus(appId: string, element: HTMLDivElement | null): void {
  if (element === null || returnFocusToApp === undefined) return;
  const matchesApp = returnFocusToApp === appId;
  clearDeckyShadPs4LibraryBadgeFocus();
  if (matchesApp) requestDeckySteamGamepadFocusAfterMount(element, 6);
}

export function clearDeckyShadPs4LibraryBadgeFocus(): void {
  returnFocusToApp = undefined;
}
