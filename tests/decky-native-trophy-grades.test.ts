import assert from "node:assert/strict";
import test from "node:test";
import type { NativeSteamAchievement, NativeSteamAchievements } from "../src/platform/decky/decky-native-steam-achievement-types";
import { nativeTrophyGradeIcon } from "../src/platform/decky/decky-native-trophy-grade-icon";
import { loadLocalComponent } from "./helpers/render-decky-component";

const jump = loadLocalComponent("src/platform/decky/decky-native-achievement-jump.ts", {
  "./decky-steam-gamepad-focus": {},
}).exports;
const { observeNativeTrophyGrades } = loadLocalComponent("src/platform/decky/decky-native-trophy-grades.ts", {
  "./decky-native-achievement-jump": jump,
}).exports;

test("the four trophy grades have distinct cup icons with accessible text", () => {
  const grades = ["bronze", "silver", "gold", "platinum"] as const;
  const icons = grades.map(nativeTrophyGradeIcon);
  assert.equal(new Set(icons.map(icon => icon.src)).size, 4);
  assert.ok(icons.every(icon => icon.alt.length > 0 && icon.src.startsWith("data:image/svg+xml,")));
});

test("native trophy icons follow recycled rows and leave the native description intact", (context) => {
  let scheduleMutation: () => void = () => undefined;
  let frame: FrameRequestCallback | undefined;
  let observedRoot: unknown;
  const Observer = class {
    constructor(schedule: () => void) { scheduleMutation = schedule; }
    observe(root: unknown) { observedRoot = root; }
    disconnect() {}
  };

  const row: NativeSteamAchievement = {
    strID: "rpcs3:NPWR01234_00:4", strName: "Trophy title", strDescription: "Srebro · Zachowaj cały opis.",
    strImage: "game-art", trophyGrade: "silver", bAchieved: false, bHidden: false, rtUnlocked: 0,
    flMinProgress: 0, flCurrentProgress: 0, flMaxProgress: 1,
  };
  const recycled = { ...row, strID: "shadps4:NPWR12345_00:5", trophyGrade: "gold" as const };
  const hidden = { ...recycled, strID: "shadps4:NPWR12345_00:6", bHidden: true };
  const model: NativeSteamAchievements = {
    nAchieved: 0, nTotal: 3, vecHighlight: [], vecAchievedHidden: [], vecUnachieved: [row, recycled, hidden],
  };
  const description = {
    textContent: row.strDescription,
    children: [] as HTMLImageElement[],
    isConnected: true,
    matches: () => true,
    prepend(icon: HTMLImageElement) {
      this.children.unshift(icon);
      Object.defineProperty(icon, "parentElement", { value: this, configurable: true });
    },
    __reactFiber$test: { memoizedProps: { achievement: { api_name: recycled.strID } } },
  };
  const card = {
    querySelectorAll: () => [description],
    __reactFiber$test: { memoizedProps: { achievement: { api_name: row.strID } } },
  };
  const overlayList = {
    querySelectorAll: (selector: string) => selector.includes("tableindex") ? [card] : [description],
  };
  const document = {
    body: {},
    defaultView: {
      MutationObserver: Observer,
      requestAnimationFrame: (callback: FrameRequestCallback) => { frame = callback; return 1; },
      cancelAnimationFrame: () => { frame = undefined; },
    },
    createElement() {
      const dataset: Record<string, string> = {};
      return {
        dataset, style: {}, hasAttribute: (name: string) => name === "data-ac-trophy-grade" && dataset["acTrophyGrade"] !== undefined,
        remove() {
          description.children = description.children.filter(child => child !== this as unknown as HTMLImageElement);
          Object.defineProperty(this, "parentElement", { value: null, configurable: true });
        },
      };
    },
  };
  let surface: { model: NativeSteamAchievements; isList: boolean } | undefined = { model, isList: true };
  const dispose = observeNativeTrophyGrades(document as unknown as Document, () => surface, overlayList as unknown as HTMLElement);
  context.after(dispose);
  assert.equal(observedRoot, overlayList);

  function redraw(): void {
    scheduleMutation();
    frame?.(0);
  }

  redraw();
  assert.equal(description.children[0]?.dataset["acTrophyGrade"], "silver");
  redraw();
  assert.equal(description.children.length, 1);
  assert.equal(description.textContent, row.strDescription);
  card.__reactFiber$test.memoizedProps.achievement.api_name = hidden.strID;
  redraw();
  assert.equal(description.children.length, 0);

  surface = { model, isList: false };
  redraw();
  assert.equal(description.children[0]?.dataset["acTrophyGrade"], "gold");
  surface = undefined;
  redraw();
  assert.equal(description.children.length, 0);
});
