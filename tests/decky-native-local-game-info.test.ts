import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { setDeckyBackendCallImplementationForTests } from "../src/platform/decky/decky-backend-bridge";
import { createNativeLocalGameInfoSection } from "../src/platform/decky/decky-native-local-game-info";

class FixtureElement {
  public readonly dataset: Record<string, string> = {};
  public readonly style: Record<string, string> = {};
  public readonly children: FixtureElement[] = [];
  public parentElement: FixtureElement | null = null;
  public textContent = "";
  public src = "";
  public isConnected = true;

  public constructor(public readonly tagName: string, public readonly ownerDocument: FixtureDocument) {}

  public append(...children: FixtureElement[]) {
    for (const child of children) {
      child.remove();
      child.parentElement = this;
      this.children.push(child);
    }
  }

  public prepend(child: FixtureElement) {
    child.remove();
    child.parentElement = this;
    this.children.unshift(child);
  }

  public remove() {
    if (this.parentElement === null) return;
    this.parentElement.children.splice(this.parentElement.children.indexOf(this), 1);
    this.parentElement = null;
  }

  public setAttribute() {}

  public all(): FixtureElement[] {
    return [this, ...this.children.flatMap((child) => child.all())];
  }
}

class FixtureDocument {
  public createElement(tagName: string): FixtureElement {
    return new FixtureElement(tagName, this);
  }
}

const appId = 3_400_000_042;
const viewer = "76561198000000000";
const doc = new FixtureDocument();
const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO9R5XkAAAAASUVORK5CYII=";
const tick = () => new Promise((resolve) => setImmediate(resolve));
const target = (element: FixtureElement) => element as unknown as HTMLElement;

function useReply(context: TestContext, reply: () => unknown) {
  const calls: Array<{ method: string; payload: unknown }> = [];
  setDeckyBackendCallImplementationForTests(async <T>(method: string, payload: unknown) => {
    calls.push({ method, payload });
    return await reply() as T;
  });
  context.after(() => setDeckyBackendCallImplementationForTests(undefined));
  return calls;
}

test("console details use the verified provider and preserve existing Steam content after a remount", async (context) => {
  let data: unknown;
  const calls = useReply(context, () => data);
  const controller = createNativeLocalGameInfoSection();
  for (const [provider, titleId, system] of [
    ["rpcs3", "BLUS31078", "PlayStation 3"],
    ["shadps4", "CUSA00900", "PlayStation 4"],
    ["xenia", "4D53085B", "Xbox 360"],
  ] as const) {
    const oldTab = doc.createElement("main");
    const tab = doc.createElement("main");
    const cover = doc.createElement("img");
    const quickLinks = doc.createElement("nav");
    const collections = doc.createElement("aside");
    tab.append(cover, quickLinks, collections);
    data = { status: "ready", appId, titleId, title: "Installed title", version: "1.02", artwork: png, artworkType: "icon" };
    const visit = { appId, viewer, provider, identity: "shortcut", isCurrent: () => true };
    controller.sync(visit, target(oldTab));
    await tick();
    controller.sync(visit, undefined);
    assert.deepEqual(oldTab.children, []);
    controller.sync(visit, target(tab));

    assert.deepEqual(calls.at(-1), {
      method: "get_" + provider + "_shortcut_game_info", payload: { appid: String(appId), steamId64: viewer },
    });
    assert.deepEqual(oldTab.children, []);
    assert.deepEqual(tab.children.slice(1), [cover, quickLinks, collections]);
    const panel = tab.children[0];
    assert.ok(panel);
    const nodes = panel.all();
    assert.ok(nodes.some((node) => node.textContent === system));
    assert.ok(nodes.some((node) => node.textContent === titleId));
    assert.ok(nodes.some((node) => node.textContent === "1.02"));
    assert.ok(nodes.some((node) => node.src === png));
    assert.equal(controller.hasActiveVisit(), true);
    controller.clear();
    assert.equal(controller.hasActiveVisit(), false);
    assert.deepEqual(tab.children, [cover, quickLinks, collections]);
  }
  assert.equal(calls.length, 3, "replacing a tab container reuses the current verified data");
});

test("Game Info drops late results and omits unavailable fields and remote art", async (context) => {
  let settle: (data: unknown) => void = () => assert.fail("the original request did not start");
  let response: unknown = new Promise((resolve) => { settle = resolve; });
  useReply(context, () => response);
  const controller = createNativeLocalGameInfoSection();
  const tab = doc.createElement("main");
  let active = true;
  const visit = { appId, viewer, provider: "xenia" as const, identity: "shortcut", isCurrent: () => active };
  controller.sync(visit, target(tab));
  active = false;
  response = { status: "ready", appId, titleId: "4D53085B", artwork: "https://example.invalid/cover.png" };
  controller.sync({ ...visit, viewer: "76561198000000001", isCurrent: () => true }, target(tab));
  settle({ status: "ready", appId, titleId: "4D53085B", title: "Old Visit Title" });
  await tick();

  assert.equal(tab.children.length, 1);
  const labels = tab.all().map((node) => node.textContent);
  assert.ok(labels.includes("4D53085B"));
  assert.ok(!labels.includes("Old Visit Title"));
  assert.ok(!labels.includes("Game version"));
  assert.ok(!tab.all().some((node) => node.tagName === "img"));

  response = { status: "ready", appId: appId + 1, titleId: "4D53085B" };
  controller.sync({ ...visit, appId, identity: "shortcut edited", isCurrent: () => true }, target(tab));
  await tick();
  assert.deepEqual(tab.children, []);
});
