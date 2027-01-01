import assert from "node:assert/strict";
import test from "node:test";
import { updateText } from "../src/platform/decky/ac-emulator-update-text";
import { components } from "./helpers/decky-component-declarations";

type Node = { type: unknown; props: { children?: unknown; onClick?: () => void } };

function elements(value: unknown): Node[] {
  if (Array.isArray(value)) return value.flatMap(elements);
  if (!value || typeof value !== "object" || !("props" in value)) return [];
  const node = value as Node;
  return [node, ...elements(node.props.children)];
}

test("emulator details explain detection and keep installation behind a reviewed offer", async () => {
  const button = (view: Node[], label: string) => view.find(node => node.type === "button"
    && (Array.isArray(node.props.children) ? node.props.children.join("") : node.props.children) === label);
  const base = { name: "PCSX2", kind: "appimage", manual: true, id: "portable", path: "/home/deck/Apps/pcsx2.AppImage",
    games: 4, cores: 0, version: "2.0", channel: "stable", restore: "" };
  let row: { status: string; build?: string; review?: string; kind: string; manual: boolean } = { ...base, status: "pinned" };
  let confirm: string | undefined;
  let stateIndex = 0;
  let request: { action: string; args: object } | undefined;
  const { UpdatePanel } = await components("ac-emulator-updates.tsx",
    ["UpdatePanel", "tabs", "badgeCount", "stack", "rail", "control", "iconControl", "paired", "help", "packageOnly"], {
      createElement: (type: unknown, props: object, ...children: unknown[]) =>
        ({ type, props: { ...props, children: children.length === 1 ? children[0] : children } }),
      Fragment: "fragment", DialogButton: "button", Focusable: "region", DeckyModalTabs: "tabs",
      DeckyModalScroll: "scroll-panel", ToggleField: "toggle", DeckyQamDesignIcon: "icon",
      updateText, readNativeSteamLocale: () => "en",
      useState: (initial: unknown) => {
        switch (stateIndex++) {
          case 0: return [{ rows: [row], history: [] }, () => {}];
          case 1: return [1, () => {}];
          case 2: return [row, () => {}];
          case 5: return [confirm, (next?: string) => { confirm = next; }];
          default: return [initial, () => {}];
        }
      },
      useRef: (initial: unknown) => ({ current: initial }),
      useEffect: () => {}, useLayoutEffect: () => {},
      request: async (action: string, args: object) => { request = { action, args }; return {}; },
    });
  const render = () => {
    stateIndex = 0;
    return elements(UpdatePanel({ back: { current: () => false }, updateCount: () => {} }));
  };
  const labels = (key: Parameters<typeof updateText>[1]) => updateText("en", key);
  for (const [status, guidance] of [
    ["pinned", "pinnedHelp"], ["unsupported", "unsupportedHelp"], ["unverified", "unverifiedHelp"],
  ] as const) {
    row = { ...base, status };
    const view = render();
    assert.ok(view.some(node => node.props.children === labels(guidance)), status);
    assert.equal(button(view, labels("install")), undefined);
    assert.equal(button(view, labels("queue")), undefined);
    assert.ok(!view.some(node => node.props.children === labels("manualReplace")), status);
  }

  row = { ...base, status: "available", build: "digest" };
  assert.equal(button(render(), labels("install")), undefined);
  row = { ...row, review: "verified-review" };
  const review = render();
  assert.ok(review.some(node => node.props.children === labels("manualReplace")));
  const install = button(review, labels("install"));
  assert.ok(install);
  install.props.onClick?.();
  assert.equal(request, undefined, "opening confirmation must not install");
  const confirmation = render();
  assert.ok(confirmation.some(node => node.props.children === labels("manualReplace")));
  const accept = button(confirmation, labels("confirm") + " · " + labels("install"));
  assert.ok(accept);
  accept.props.onClick?.();
  assert.deepEqual(request, { action: "install", args: { id: base.id, review: "verified-review" } });

  row = { ...row, kind: "flatpak" };
  assert.ok(!render().some(node => node.props.children === labels("manualReplace")));
});

test("emulator update reasons and same-path notice exist in all five locales", () => {
  for (const key of ["pinnedHelp", "unsupportedHelp", "unverifiedHelp", "manualReplace"] as const) {
    const translations = (["en", "de", "es", "pl", "ru"] as const).map(locale => updateText(locale, key));
    assert.equal(new Set(translations).size, translations.length);
    assert.ok(translations.every(Boolean));
  }
});
