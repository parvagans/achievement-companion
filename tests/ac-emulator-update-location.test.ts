import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import test from "node:test";
import { components } from "./helpers/decky-component-declarations";
import { updateText } from "../src/platform/decky/ac-emulator-update-text";

type Element = { type: unknown; props: { children?: unknown; ref?: { current: unknown }; onClick?: () => void } };

function elements(value: unknown): Element[] {
  if (Array.isArray(value)) return value.flatMap(elements);
  if (!value || typeof value !== "object" || !("props" in value)) return [];
  const node = value as Element;
  return [node, ...elements(node.props.children)];
}

test("the emulator update dialog can choose, change and forget a custom AppImage folder", async () => {
  const values: unknown[] = [];
  const refs: { current: unknown }[] = [];
  const afterRender: (() => void)[] = [];
  const requests: { action: string; args?: object }[] = [];
  const paths = [undefined, "/run/media/deck/SSD/Emulators", "/home/deck/Apps"];
  const pickerStarts: (string | undefined)[] = [];
  const focused: unknown[] = [];
  let installLocation: string | undefined = "";
  let stateIndex = 0;
  let refIndex = 0;
  let mounted = false;
  let popups = 0;
  const back = { current: () => false };
  const labels = (key: Parameters<typeof updateText>[1]) => updateText("en", key);
  const { UpdatePanel } = await components("ac-emulator-updates.tsx",
    ["UpdatePanel", "tabs", "badgeCount", "stack", "rail", "control", "iconControl", "paired", "help", "packageOnly"], {
      createElement: (type: unknown, props: object, ...children: unknown[]) =>
        ({ type, props: { ...props, children: children.length === 1 ? children[0] : children } }),
      Fragment: "fragment", DialogButton: "button", Focusable: "region", DeckyModalTabs: "tabs",
      DeckyModalScroll: "scroll-panel", ToggleField: "toggle", DeckyQamDesignIcon: "icon",
      updateText, readNativeSteamLocale: () => "en",
      useState: (initial: unknown) => {
        const index = stateIndex++;
        if (!(index in values)) values[index] = initial;
        return [values[index], (next: unknown) => {
          values[index] = typeof next === "function" ? next(values[index]) : next;
        }];
      },
      useRef: (initial: unknown) => {
        const index = refIndex++;
        return refs[index] ??= { current: initial };
      },
      useEffect: (run: () => void, deps: unknown[]) => {
        if (!deps.length && !mounted) afterRender.push(() => { mounted = true; run(); });
      },
      useLayoutEffect: (run: () => void) => afterRender.push(run),
      requestDeckySteamGamepadFocusAfterMount: (node: unknown) => focused.push(node),
      request: async (action: string, args?: { path?: string }) => {
        requests.push({ action, args });
        if (action === "setInstallLocation") installLocation = args?.path;
        if (action === "forgetInstallLocation") installLocation = undefined;
        return { rows: [], checked: Date.now() / 1000, history: [], installLocation, manualCount: 0 };
      },
      beginDeckyCompactPopup: () => { popups++; return () => { popups--; }; },
      pickDeckyFolder: async (start?: string) => { pickerStarts.push(start); return paths.shift(); },
      toolEvent: () => undefined,
    });

  function render(): Element[] {
    stateIndex = 0; refIndex = 0;
    const tree = elements(UpdatePanel({ back, updateCount: () => undefined }));
    for (const effect of afterRender.splice(0)) effect();
    return tree;
  }
  function click(tree: Element[], label: string) {
    const button = tree.find(node => node.type === "button" && node.props.children === label);
    assert.ok(button, label);
    button.props.onClick?.();
  }

  render();
  await setImmediate();
  const opener = {};
  const empty = render();
  const shortcut = empty.find(node => node.type === "button" && node.props.children === labels("chooseInstallLocation"));
  assert.ok(shortcut?.props.ref);
  shortcut.props.ref.current = opener;
  click(empty, labels("chooseInstallLocation"));
  await setImmediate();
  render();
  assert.equal(popups, 0);
  assert.deepEqual(requests.map(request => request.action), ["status"]);
  assert.equal(focused.at(-1), opener);

  click(render(), labels("chooseInstallLocation"));
  await setImmediate();
  assert.deepEqual(requests.at(-1), { action: "setInstallLocation", args: { path: "/run/media/deck/SSD/Emulators" } });

  const tabs = render().find(node => node.type === "tabs");
  const actions = (tabs?.props as { actions?: unknown })?.actions;
  const settings = elements(actions).find(node => (node.props as Record<string, unknown>)["aria-label"] === labels("settings"));
  assert.ok(settings);
  settings.props.onClick?.();
  const view = render();
  assert.ok(view.some(node => node.props.children === labels("installLocation")));
  click(view, labels("changeInstallLocation"));
  await setImmediate();
  assert.deepEqual(pickerStarts, ["/home", "/home", "/run/media/deck/SSD/Emulators"]);
  assert.deepEqual(requests.at(-1), { action: "setInstallLocation", args: { path: "/home/deck/Apps" } });

  click(render(), labels("forgetInstallLocation"));
  await setImmediate();
  assert.equal(requests.at(-1)?.action, "forgetInstallLocation");
  assert.ok(render().some(node => node.type === "button" && node.props.children === labels("chooseInstallLocation")));
  assert.equal(popups, 0);
});
