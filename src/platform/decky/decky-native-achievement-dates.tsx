import { cloneElement, isValidElement, useCallback, useState, type CSSProperties, type ReactElement, type ReactNode } from "react";
import type { NativeSteamLanguage } from "@core/settings";
import { useDeckySettings } from "./decky-settings";
import { mapNativeChildren, wrapNativeRenderer } from "./decky-native-achievement-actions";
import { readSteamGamepadMainWindow } from "./decky-native-ra-achievement-controls";
import { nativeSteamText as t } from "./native-localization";

const localStyles: CSSProperties = { display: "inline-flex", alignItems: "center", gap: ".35em", fontVariantNumeric: "tabular-nums", whiteSpace: "var(--ac-unlock-space, nowrap)" };
const lockStyles: CSSProperties = { display: "inline-block", inlineSize: "1em", blockSize: "1em", flex: "none", backgroundColor: "currentColor",
  mask: "var(--ac-native-achievement-unlock-icon) center / contain no-repeat" };
const supportedRegionalLocales: Readonly<Record<string, string>> = { AT: "de-AT", DE: "de-DE", ES: "es-ES", PL: "pl-PL", RU: "ru-RU" };
const dateFormatters = new Map<string, Intl.DateTimeFormat>();

function readSteamDateCountry(host: Window): string | undefined {
  const country = new URLSearchParams(host.location.search).get("COUNTRY");
  if (country !== null) return country;
  // The in-game menu lives in a popup without Steam's regional query parameters.
  const mainWindow = readSteamGamepadMainWindow();
  return new URLSearchParams(mainWindow?.location.search).get("COUNTRY") ?? undefined;
}

function parseLocale(locale: string | undefined): Intl.Locale | undefined {
  if (!locale) return undefined;
  try { return new Intl.Locale(locale); } catch { return undefined; }
}

/** Steam country and browser locale describe the region even when menu labels are in English. */
export function resolveNativeAchievementDateLocale(preference: NativeSteamLanguage, country: string | undefined, browserLanguage: string | undefined): string | undefined {
  const browserLocale = parseLocale(browserLanguage);
  const region = country?.toUpperCase();
  const countryLocale = region !== undefined && /^[A-Z]{2}$/u.test(region) ? supportedRegionalLocales[region] : undefined;
  if (preference !== "auto" && preference !== "en") {
    if (browserLocale?.language === preference && browserLocale.region) return browserLocale.toString();
    const declared = parseLocale(countryLocale);
    if (declared?.language === preference) return declared.toString();
    const preferredRegion = new Intl.Locale(preference).maximize().region;
    return preferredRegion === undefined ? preference : `${preference}-${preferredRegion}`;
  }
  if (countryLocale !== undefined && parseLocale(countryLocale)?.language !== browserLocale?.language) return countryLocale;
  if (browserLocale?.region === region || region === undefined || !/^[A-Z]{2}$/u.test(region)) return browserLocale?.toString();
  return countryLocale ?? new Intl.Locale(browserLocale?.language ?? "en", { region }).toString();
}

function isUnlockTime(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 8.64e12;
}

export function formatNativeAchievementUnlockTime(seconds: number, locale?: string, timeZone?: string, dateOnly = false): string | undefined {
  if (!isUnlockTime(seconds)) return undefined;
  const key = `${locale ?? ""}:${timeZone ?? ""}:${dateOnly}`;
  let formatter = dateFormatters.get(key);
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat(locale, {
      year: "2-digit", month: "2-digit", day: "2-digit", ...(!dateOnly ? { hour: "numeric", minute: "2-digit" } : {}),
      ...(timeZone !== undefined ? { timeZone } : {}),
    });
    dateFormatters.set(key, formatter);
  }
  return formatter.format(seconds * 1000);
}

export function useAchievementDateLocale() {
  const { nativeSteamLanguage } = useDeckySettings();
  const [locale, setLocale] = useState(() => resolveNativeAchievementDateLocale(nativeSteamLanguage, undefined, undefined));
  const readLocale = useCallback((element: HTMLElement | null) => {
    const host = element?.ownerDocument.defaultView;
    if (host == null) return;
    setLocale(resolveNativeAchievementDateLocale(nativeSteamLanguage, readSteamDateCountry(host),
      host.navigator.language || host.document.documentElement.lang));
  }, [nativeSteamLanguage]);
  return { locale, readLocale };
}

export function NativeAchievementUnlockTime({ seconds, dateOnly = false }: { readonly seconds: number; readonly dateOnly?: boolean }): ReactElement | null {
  const { locale, readLocale } = useAchievementDateLocale();
  const formatted = formatNativeAchievementUnlockTime(seconds, locale, undefined, dateOnly);
  if (formatted === undefined) return null;
  const label = t("unlockedAt", { date: formatted });
  return <time ref={readLocale} className="ac-native-achievement-unlock-time" dateTime={new Date(seconds * 1000).toISOString()} aria-label={label} title={label} style={localStyles}>
    <span aria-hidden="true" style={lockStyles} />{formatted}
  </time>;
}

interface NativeProgress {
  readonly unlocked?: unknown;
  readonly unlock_time?: unknown;
}

function readUnlockTime(progress: unknown): number | undefined {
  const data = progress as NativeProgress | null | undefined;
  return (data?.unlocked === true || data?.unlocked === 1) && isUnlockTime(data.unlock_time) ? data.unlock_time : undefined;
}

/** Keep Steam's virtualizer, row renderer, and other metadata. Replace only its verified earned-date slot. */
export function createNativeAchievementDateDecorator(): ReturnType<typeof wrapNativeRenderer> {
  const wrapDateSlot = wrapNativeRenderer((rendered, slotProps) => {
    const seconds = readUnlockTime(slotProps["progress"]);
    if (seconds === undefined || !isValidElement<{ children?: ReactNode }>(rendered)) return rendered;
    // The verified theme pane sets these variables. Until then, retain Steam's exact date and layout.
    return cloneElement(rendered, {}, <>
      <span style={{ display: "var(--ac-native-row-date-original, inline)" }}>{rendered.props.children}</span>
      <span style={{ display: "var(--ac-native-row-date-themed, none)" }}><NativeAchievementUnlockTime seconds={seconds} /></span>
    </>);
  });
  const wrapRow = wrapNativeRenderer((rendered, rowProps) => {
    const seconds = readUnlockTime(rowProps["progress"]);
    if (seconds === undefined) return rendered;
    return mapNativeChildren(rendered, node => {
      if (typeof node.type !== "function" || readUnlockTime(node.props["progress"]) !== seconds) return node;
      const source = String(node.type);
      if (!source.includes("#Achievements_Row_UnlockedOnDate") || !source.includes("#Achievements_Row_ProgressCount")) return node;
      return wrapDateSlot(node);
    });
  });
  return wrapNativeRenderer(rendered => mapNativeChildren(rendered, node => {
    const renderItem = node.props["renderItem"];
    if (typeof renderItem !== "function" || typeof node.props["nRows"] !== "number" || typeof node.props["getItemKey"] !== "function") return node;
    const estimate = node.props["nItemHeight"];
    const measure = node.props["measureElement"];
    // Steam measures during each image ref attachment. Use the existing
    // estimate until ResizeObserver delivers the real, variable row height.
    const sizes = new WeakMap<Element, number>();
    const deferred = typeof estimate === "number" && estimate > 0 && typeof measure === "function"
      && node.props["bDynamic"] === true && typeof ResizeObserver !== "undefined" ? {
        // Avoid mounting a second screen of artwork before the first paint.
        ...(typeof node.props["overscan"] === "number" ? { overscan: Math.min(3, node.props["overscan"]) } : {}),
        measureElement(element: Element, entry?: ResizeObserverEntry, instance?: unknown) {
          if (!entry) return sizes.get(element) ?? estimate;
          const height = measure(element, entry, instance) as number;
          if (height > 0) sizes.set(element, height);
          return height;
        },
      } : {};
    return cloneElement(node, { ...deferred, renderItem(index: number) {
      return mapNativeChildren(renderItem(index) as ReactNode, row => typeof row.props["tableindex"] === "number"
        && readUnlockTime(row.props["progress"]) !== undefined ? wrapRow(row) : row);
    } });
  }));
}
