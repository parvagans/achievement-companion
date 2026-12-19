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
  let mutation: (records: object[]) => void = () => undefined;
  let frame: FrameRequestCallback | undefined;
  let observedRoot: unknown;
  const Observer = class {
    constructor(schedule: (records: object[]) => void) { mutation = schedule; }
    observe(root: unknown) { observedRoot = root; }
    disconnect() {}
  };

  const row: NativeSteamAchievement = {
    strID: "rpcs3:NPWR01234_00:4", strName: "Trophy title", strDescription: "Srebro · Zachowaj cały opis.",
    strImage: "game-art", trophyGrade: "silver", bAchieved: false, bHidden: false, rtUnlocked: 0,
    flMinProgress: 0, flCurrentProgress: 0, flMaxProgress: 1,
  };
  const recycled = { ...row, strID: "psn:5", trophyGrade: "gold" as const, psnProgress: .39,
    flCurrentProgress: 39, flMaxProgress: 100 };
  const hidden = { ...recycled, strID: "shadps4:NPWR12345_00:6", bHidden: true };
  const model: NativeSteamAchievements = {
    nAchieved: 0, nTotal: 3, vecHighlight: [], vecAchievedHidden: [], vecUnachieved: [row, recycled, hidden],
  };
  const description = {
    textContent: row.strDescription,
    childNodes: [{ nodeType: 3, textContent: row.strDescription }],
    children: [] as HTMLImageElement[],
    isConnected: true,
    matches: () => true,
    prepend(icon: HTMLImageElement) {
      this.children.unshift(icon);
      Object.defineProperty(icon, "parentElement", { value: this, configurable: true });
    },
    __reactFiber$test: { memoizedProps: { achievement: { api_name: recycled.strID } } },
  };
  const cardAttributes = new Map<string, string>();
  const card = {
    nodeType: 1,
    matches: () => true,
    parentElement: null,
    closest: (selector: string): unknown => selector.includes("tableindex") ? card : null,
    querySelectorAll: () => [description],
    children: [] as HTMLImageElement[],
    isConnected: true,
    setAttribute: (name: string, value: string) => cardAttributes.set(name, value),
    removeAttribute: (name: string) => cardAttributes.delete(name),
    append(element: HTMLImageElement) {
      this.children.push(element);
      Object.defineProperty(element, "parentElement", { value: this, configurable: true });
    },
    __reactFiber$test: { memoizedProps: { achievement: { api_name: row.strID } } },
  };
  let listSearches = 0;
  const overlayList = {
    contains: (element: unknown) => element === card || element === description,
    querySelectorAll: (selector: string) => { listSearches++; return selector.includes("tableindex") ? [card] : [description]; },
  };
  const styles: unknown[] = [];
  const document = {
    body: {},
    head: { append: (style: unknown) => styles.push(style) },
    defaultView: {
      MutationObserver: Observer,
      requestAnimationFrame: (callback: FrameRequestCallback) => { frame = callback; return 1; },
      cancelAnimationFrame: () => { frame = undefined; },
    },
    createElement(tagName: string) {
      const dataset: Record<string, string> = {};
      const attributes = new Map<string, string>();
      return {
        tagName, dataset, style: {}, content: [] as HTMLElement[],
        setAttribute: (name: string, value: string) => attributes.set(name, value),
        getAttribute: (name: string) => attributes.get(name),
        hasAttribute: (name: string) => attributes.has(name) || name === "data-ac-trophy-grade" && dataset["acTrophyGrade"] !== undefined,
        append(...nodes: HTMLElement[]) { this.content.push(...nodes); },
        remove() {
          description.children = description.children.filter(child => child !== this as unknown as HTMLImageElement);
          card.children = card.children.filter(child => child !== this as unknown as HTMLImageElement);
          const index = styles.indexOf(this);
          if (index >= 0) styles.splice(index, 1);
          Object.defineProperty(this, "parentElement", { value: null, configurable: true });
        },
      };
    },
  };
  let surface: { model: NativeSteamAchievements; isList: boolean; isPs5?: boolean } | undefined = { model, isList: true };
  let updateModel: (() => void) | undefined;
  const dispose = observeNativeTrophyGrades(document as unknown as Document, () => surface, overlayList as unknown as HTMLElement,
    (update: () => void) => { updateModel = update; return () => { updateModel = undefined; }; });
  context.after(dispose);
  assert.equal(observedRoot, overlayList);

  function redraw(): void {
    mutation([{ type: "characterData", target: { nodeType: 3, parentElement: card }, addedNodes: [], removedNodes: [] }]);
    const pending = frame;
    frame = undefined;
    pending?.(0);
  }

  redraw();
  assert.equal(description.children[0]?.dataset["acTrophyGrade"], "silver");
  assert.equal(listSearches, 1);
  mutation([{ type: "characterData", target: { nodeType: 3, parentElement: null }, addedNodes: [], removedNodes: [] }]);
  assert.equal(frame, undefined, "text changes outside trophy rows do not schedule reconciliation");
  mutation([{ type: "childList", target: { nodeType: 1, closest: () => null }, removedNodes: [],
    addedNodes: [{ nodeType: 1, matches: () => true }] }]);
  assert.equal(frame, undefined, "a grade's own insertion must not queue another full pass");
  redraw();
  assert.equal(description.children.length, 1);
  assert.equal(description.textContent, row.strDescription);
  card.__reactFiber$test.memoizedProps.achievement.api_name = recycled.strID;
  redraw();
  const readProgress = (): (HTMLImageElement & { content: HTMLElement[] }) | undefined =>
    card.children.find(child => child.hasAttribute("data-ac-psn-trophy-progress")) as
      (HTMLImageElement & { content: HTMLElement[] }) | undefined;
  assert.equal(readProgress()?.content[1]?.textContent, "39%");
  assert.equal(readProgress()?.content[2]?.textContent, "39 / 100");
  assert.equal(cardAttributes.get("data-ac-psn-trophy-progress-row"), "partial");
  assert.equal(listSearches, 1, "recycled rows do not scan the whole list again");
  assert.equal(styles.length, 1);
  surface = { model: { ...model, vecUnachieved: [{ ...recycled, flCurrentProgress: 45, psnProgress: .45 }, hidden] }, isList: true };
  updateModel?.();
  frame?.(0);
  assert.equal(readProgress()?.content[1]?.textContent, "45%");
  assert.equal(readProgress()?.content[2]?.textContent, "45 / 100");
  assert.equal(description.children.length, 1);
  assert.equal(card.children.length, 1);
  surface = { model: { ...model, vecHighlight: [{ ...recycled, bAchieved: true }], vecUnachieved: [hidden] },
    isList: true, isPs5: true };
  redraw();
  assert.equal(cardAttributes.get("data-ac-psn-trophy-progress-row"), "earned");
  assert.equal((readProgress()?.content[0] as HTMLProgressElement | undefined)?.value, 1);
  assert.equal(readProgress()?.getAttribute("aria-hidden"), "true");
  assert.equal(readProgress()?.content.length, 1);
  card.__reactFiber$test.memoizedProps.achievement.api_name = hidden.strID;
  redraw();
  assert.equal(description.children.length, 0);
  assert.equal(readProgress(), undefined);
  assert.equal(cardAttributes.size, 0);
  assert.equal(styles.length, 0);

  surface = { model, isList: false };
  redraw();
  assert.equal(description.children[0]?.dataset["acTrophyGrade"], "gold");
  assert.equal(readProgress(), undefined);
  surface = undefined;
  redraw();
  assert.equal(description.children.length, 0);
});
