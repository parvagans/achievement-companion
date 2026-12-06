import assert from "node:assert/strict";
import test from "node:test";
import { observeDeckySurfaceLayout, resolveDeckySurfaceLayout } from "../src/platform/decky/decky-responsive-surface";
import { normalizeDeckySteamHardware } from "../src/platform/decky/decky-steam-hardware";

test("available Steam space controls layout across handhelds, docked Decks, and computers", () => {
  const layout = resolveDeckySurfaceLayout;
  assert.equal(layout("qam", 300, 440, "handheld"), "regular");
  assert.equal(layout("qam", 350, 450, "computer"), "expanded");
  assert.equal(layout("qam", 350, 450, "handheld"), "regular");
  assert.equal(layout("qam", 376, 380, "computer"), "compact");
  assert.equal(layout("qam", 376, 450, "handheld"), "expanded");
  assert.equal(layout("full-screen", 854, 534, "handheld"), "regular");
  assert.equal(layout("full-screen", 1080, 620, "computer"), "expanded");
  assert.equal(layout("full-screen", 1080, 620, "handheld"), "regular");
  assert.equal(layout("full-screen", 1500, 844, "handheld"), "expanded");
  assert.equal(layout("full-screen", 1500, 844, "unknown"), "expanded");
  assert.equal(layout("full-screen", 1500, 460, "computer"), "compact");
  assert.equal(layout("full-screen", 650, 844, "computer"), "compact");
});

function fixture() {
  const attributes = new Map<string, string>();
  const observed: object[] = [];
  let resize = () => {};
  let writes = 0;
  let disconnected = false;
  const owner = Object.assign(new EventTarget(), {
    innerHeight: 844,
    visualViewport: new EventTarget(),
    getComputedStyle: () => ({ overflowY: "auto" }),
    ResizeObserver: class {
      constructor(update: () => void) { resize = update; }
      observe(element: object) { observed.push(element); }
      disconnect() { disconnected = true; }
    },
  });
  const ownerDocument = { defaultView: owner };
  const pane = { clientHeight: 450, parentElement: null, ownerDocument };
  const root = {
    clientWidth: 350,
    clientHeight: 1600,
    ownerDocument,
    parentElement: pane,
    getAttribute: (key: string) => attributes.get(key) ?? null,
    setAttribute: (key: string, value: string) => { writes++; attributes.set(key, value); },
    removeAttribute: (key: string) => attributes.delete(key),
    toggleAttribute: (key: string, value: boolean) => value ? attributes.set(key, "") : attributes.delete(key),
  };
  return {
    root, pane, attributes, observed, owner,
    element: root as unknown as HTMLElement,
    resize: () => resize(),
    writes: () => writes,
    disconnected: () => disconnected,
  };
}

test("QAM uses the visible pane height, records cached hardware, and updates in place on resize", async () => {
  const f = fixture();
  const steamMachine = normalizeDeckySteamHardware({ kind: "steam-machine", isSteamOS: true });
  const stop = observeDeckySurfaceLayout(f.element, "qam", Promise.resolve(steamMachine));
  assert.deepEqual(f.observed, [f.root, f.pane]);
  assert.equal(f.attributes.get("data-ac-responsive-layout"), "regular");
  await Promise.resolve();
  assert.equal(f.attributes.get("data-ac-responsive-hardware"), "steam-machine");
  assert.equal(f.attributes.get("data-ac-responsive-layout"), "expanded");

  f.pane.clientHeight = 382;
  f.resize();
  assert.equal(f.attributes.get("data-ac-responsive-layout"), "compact");
  f.root.clientWidth = 0;
  f.pane.clientHeight = 440;
  f.owner.dispatchEvent(new Event("resize"));
  assert.equal(f.attributes.get("data-ac-responsive-layout"), "compact");
  f.root.clientWidth = 350;
  f.owner.visualViewport.dispatchEvent(new Event("resize"));
  assert.equal(f.attributes.get("data-ac-responsive-layout"), "expanded");
  const stableWrites = f.writes();
  f.resize();
  assert.equal(f.writes(), stableWrites);
  stop();
  assert.equal(f.disconnected(), true);
  assert.equal(f.attributes.size, 0);
});

test("full-screen width and height independently constrain the layout and cleanup ignores late hardware", async () => {
  const f = fixture();
  f.root.clientWidth = 854;
  f.root.clientHeight = 534;
  const result = Promise.resolve(normalizeDeckySteamHardware({ kind: "steam-deck-oled", isSteamOS: true }));
  const stop = observeDeckySurfaceLayout(f.element, "full-screen", result);
  assert.deepEqual(f.observed, [f.root]);
  assert.equal(f.attributes.get("data-ac-responsive-layout"), "regular");
  f.root.clientHeight = 450;
  f.resize();
  assert.equal(f.attributes.get("data-ac-responsive-layout"), "compact");
  assert.equal(f.attributes.has("data-ac-responsive-narrow"), false);
  f.root.clientWidth = 680;
  f.resize();
  assert.equal(f.attributes.has("data-ac-responsive-narrow"), true);
  stop();
  await result;
  assert.equal(f.attributes.size, 0);
});
