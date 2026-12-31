import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createElement, createRef } from "react";
import { components } from "./helpers/decky-component-declarations";

test("standard modal exposes its existing native Close action without adding another focus target", async () => {
  let shown: any, focusClose: (() => boolean) | undefined, closes = 0, unregisters = 0;
  const targets: unknown[] = [];
  const { openDeckyStandardModal } = await components("decky-standard-modal.tsx", ["openDeckyStandardModal"], {
    DeckyViewportReadout: () => null,
    createElement, createRef, ConfirmModal: "native-confirm",
    takeDeckySteamGamepadFocus: (target: unknown) => { targets.push(target); return target !== undefined; },
    showModal: (element: unknown) => { shown = element; return { Close: () => { closes++; } }; },
    registerDeckyPopupCancel: () => () => { unregisters++; },
  });
  openDeckyStandardModal({ title: "Pinned Achievements", renderContent: (_close: unknown, focus: () => boolean) => { focusClose = focus; return "notes"; } });
  assert.equal(shown.type, "native-confirm");
  assert.equal(shown.props.bProgressDialog, undefined);
  assert.equal(shown.props.children[0], "notes", "no new content wrapper or focus owner");
  assert.equal(shown.props.children[1].type(), null, "the inactive diagnostic readout adds no focus target");
  const label = shown.props.strOKButtonText;
  assert.equal(label.type, "span");
  assert.equal(label.props.children, "Close");
  assert.equal(label.props.tabIndex, undefined);
  assert.equal(focusClose?.(), false, "unmounted action cannot take focus");
  const nativeButton = {};
  label.ref.current = { closest: (selector: string) => { assert.equal(selector, "button, [role='button'], [tabindex]"); return nativeButton; } };
  assert.equal(focusClose?.(), true);
  assert.equal(targets.at(-1), nativeButton);
  assert.equal(closes, 0, "moving focus never activates Close");
  assert.equal(shown.props.onOK, shown.props.onCancel);
  shown.props.onOK(); shown.props.onCancel();
  assert.equal(closes, 1); assert.equal(unregisters, 1);
  openDeckyStandardModal({ title: "AC Community", closeInHeader: true,
    renderTitle: () => "AC Community", renderContent: () => "challenges" });
  assert.equal(shown.props.bProgressDialog, true, "omit the native action from the controller focus tree");
  shown.props.onCancel();
  assert.equal(closes, 2);
});

test("achievement details use the shared native modal shell", async () => {
  const [shell, achievement] = await Promise.all([
    readFile("src/platform/decky/decky-standard-modal.tsx", "utf8"),
    readFile("src/platform/decky/decky-achievement-detail-modal.tsx", "utf8"),
  ]);
  assert.match(shell, /<ConfirmModal[\s\S]*bAlertDialog[\s\S]*onCancel=\{closeModal\}/u);
  assert.match(shell, /bHideMainWindowForPopouts: false/u);
  assert.match(shell, /min\(100%, 780px\)/u);
  assert.match(achievement, /openDeckyStandardModal\(/u);
  const pending: Array<{
    fitSteamContent: boolean;
    viewportSafe: boolean;
    preserveCompactSession: boolean;
    onClose: () => void;
    renderContent: (close: () => void, focusClose: () => boolean) => { props: { focusCloseButton: () => boolean; onViewGame?: () => void } };
  }> = [];
  const { openDeckyAchievementDetailModal } = await components("decky-achievement-detail-modal.tsx", ["openDeckyAchievementDetailModal"], {
    createElement, t: (key: string) => key, AchievementModalContent: "details",
    openDeckyStandardModal: (options: (typeof pending)[number]) => pending.push(options),
  });
  const navigation: string[] = [];
  const args = { providerId: "retroachievements", gameId: "1", achievementId: "2", compactContext: {
    onDismiss: () => navigation.push("restore"),
    onViewGame: () => navigation.push("game"),
  } };
  openDeckyAchievementDetailModal(args);
  const [detail] = pending;
  assert.ok(detail?.fitSteamContent && detail.viewportSafe && detail.preserveCompactSession);
  detail.onClose();
  assert.deepEqual(navigation, ["restore"]);
  openDeckyAchievementDetailModal(args);
  const next = pending[1]!;
  const focusClose = () => true;
  const content = next.renderContent(() => { navigation.push("close"); next.onClose(); }, focusClose);
  assert.equal(content.props.focusCloseButton, focusClose);
  content.props.onViewGame?.();
  content.props.onViewGame?.();
  assert.deepEqual(navigation, ["restore", "close", "game"]);
});

test("achievement description scroll hands directional input back at its edges", async () => {
  let sounds = 0;
  const { scrollDetailRegion } = await components("decky-modal-scroll.tsx", ["scrollDetailRegion"], {
    GamepadButton: { DIR_UP: 9, DIR_DOWN: 10 },
    playDeckySteamNavigationSound: () => { sounds++; },
  });
  const viewport = { scrollHeight: 180, clientHeight: 100, scrollTop: 0 };
  let consumed = 0;
  const press = (button: number) => scrollDetailRegion({ detail: { button }, preventDefault: () => { consumed++; },
    stopPropagation: () => {} }, viewport);
  assert.equal(press(9), false);
  assert.equal(press(10), true);
  assert.equal(viewport.scrollTop, 42);
  assert.equal(press(10), true);
  assert.equal(viewport.scrollTop, 80);
  assert.equal(press(10), false);
  assert.equal(press(9), true);
  assert.equal(press(9), true);
  assert.equal(press(9), false);
  assert.equal(consumed, 4);
  assert.equal(sounds, 4);
});

test("emulator notes scroll from the native dialog footer and release the listener on close", async () => {
  const viewport = {};
  const dialog = new EventTarget();
  const refs = [viewport, { closest: () => dialog }];
  let cleanup!: () => void;
  let scrolled = 0;
  const { ReleaseNotes } = await components("ac-emulator-updates.tsx", ["ReleaseNotes"], {
    createElement, DeckyModalScroll: "scroll-panel",
    useRef: () => ({ current: refs.shift() }),
    useLayoutEffect: (run: () => () => void) => { cleanup = run(); },
    scrollDetailRegion: (_event: unknown, target: unknown) => { assert.equal(target, viewport); scrolled++; },
  });
  const text = "Long line ".repeat(80) + "\n\nNext section";
  const panel = ReleaseNotes({ text });
  assert.equal(panel.props.viewportRef.current, viewport);
  assert.equal(panel.props.children.props.children, text);
  dialog.dispatchEvent(new Event("vgp_ondirection"));
  assert.equal(scrolled, 1);
  cleanup();
  dialog.dispatchEvent(new Event("vgp_ondirection"));
  assert.equal(scrolled, 1);
});
