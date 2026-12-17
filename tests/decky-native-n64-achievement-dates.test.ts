import assert from "node:assert/strict";
import test from "node:test";
import { createElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadLocalComponent } from "./helpers/render-decky-component";

function loadDates() {
  const actions = loadLocalComponent("src/platform/decky/decky-native-achievement-actions.tsx").exports;
  return loadLocalComponent("src/platform/decky/decky-native-achievement-dates.tsx", {
    "./decky-settings": { useDeckySettings: () => ({ nativeSteamLanguage: "de" }) },
    "./decky-native-achievement-actions": actions,
  }).exports;
}

test("achievement stamps use local regional separators, timezone, and time convention", () => {
  const { resolveNativeAchievementDateLocale, formatNativeAchievementUnlockTime } = loadDates();
  const seconds = Date.parse("2026-08-31T12:06:00Z") / 1000;
  assert.equal(resolveNativeAchievementDateLocale("auto", "DE", "en-US"), "de-DE");
  assert.equal(resolveNativeAchievementDateLocale("auto", "DE", "en-DE"), "de-DE");
  assert.equal(resolveNativeAchievementDateLocale("de", "US", "en-US"), "de-DE");
  assert.equal(resolveNativeAchievementDateLocale("auto", undefined, "en-GB"), "en-GB");
  assert.equal(formatNativeAchievementUnlockTime(seconds, "de-DE", "Europe/Berlin"), "31.08.26, 14:06");
  assert.equal(formatNativeAchievementUnlockTime(seconds, "en-GB", "Europe/London"), "31/08/26, 13:06");
  assert.match(formatNativeAchievementUnlockTime(seconds, "en-US", "America/New_York"), /08\/31\/26, 8:06\sAM/u);
  assert.equal(formatNativeAchievementUnlockTime(0, "de-DE", "Europe/Berlin"), undefined);
});

test("the native virtual date wrapper preserves the slot and supports both Steam progress formats across styles", () => {
  const { createNativeAchievementDateDecorator } = loadDates();
  const seconds = Date.parse("2026-08-31T12:06:00Z") / 1000;
  const samples = [{ unlocked: true, unlock_time: seconds }, { unlocked: 1, unlock_time: seconds },
    { unlocked: false, unlock_time: seconds }, { unlocked: true, unlock_time: 0 }];
  type Progress = (typeof samples)[number];
  const keyFor = (index: number) => index;
  function DateSlot({ progress }: { progress: Progress }): ReactElement {
    return createElement("span", { "data-native-label": progress.unlocked ? "#Achievements_Row_UnlockedOnDate" : "#Achievements_Row_ProgressCount",
      "data-native-alignment": "end" },
      progress.unlocked ? "Native unlock" : "2 / 3");
  }
  function OtherSlot({ progress }: { progress: Progress }): ReactElement {
    return createElement("span", null, progress.unlocked ? "Date comparison detail" : "Native rarity");
  }
  function Row(props: { tableindex: number; progress: Progress }): ReactElement {
    return createElement("article", { "data-tableindex": props.tableindex }, createElement(DateSlot, { progress: props.progress }),
      createElement(OtherSlot, { progress: props.progress }));
  }
  function WindowedList({ nRows, renderItem, getItemKey }: { nRows: number; renderItem(index: number): ReactNode; getItemKey(index: number): number }) {
    return createElement("section", null, Array.from({ length: nRows }, (_, index) =>
      createElement("div", { key: getItemKey(index) }, renderItem(index))));
  }
  function NativeList(): ReactElement {
    return createElement(WindowedList, {
      nRows: samples.length,
      getItemKey: keyFor,
      renderItem: index => createElement(Row, { tableindex: index, progress: samples[index]! }),
    });
  }
  const decorate = createNativeAchievementDateDecorator();
  const rendered = renderToStaticMarkup(decorate(createElement(NativeList)));
  assert.equal(rendered.match(/<time\b/gu)?.length, 2);
  assert.equal(rendered.match(/data-native-alignment="end"/gu)?.length, 4);
  assert.equal(rendered.match(/display:var\(--ac-native-row-date-original, inline\)">Native unlock/gu)?.length, 2);
  assert.equal(rendered.match(/display:var\(--ac-native-row-date-themed, none\)"><time/gu)?.length, 2);
  assert.match(rendered, /dateTime="2026-08-31T12:06:00\.000Z"/u);
  assert.match(rendered, /31\.08\.26,/u);
  assert.match(rendered, /mask:var\(--ac-native-achievement-unlock-icon\)/u);
  assert.match(rendered, /2 \/ 3/u);
  assert.match(rendered, /Native unlock/u);
  assert.equal(rendered.match(/Date comparison detail/gu)?.length, 3);
});
