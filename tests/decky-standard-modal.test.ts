import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createElement, createRef } from "react";
import { components } from "./helpers/decky-component-declarations";

test("standard modal exposes its existing native Close action without adding another focus target", async () => {
  let shown: any, focusClose: (() => boolean) | undefined, closes = 0, unregisters = 0;
  const targets: unknown[] = [];
  const { openDeckyStandardModal } = await components("decky-standard-modal.tsx", ["openDeckyStandardModal"], {
    DECKY_VIEWPORT_DIAGNOSTICS: false,
    createElement, createRef, ConfirmModal: "native-confirm",
    takeDeckySteamGamepadFocus: (target: unknown) => { targets.push(target); return target !== undefined; },
    showModal: (element: unknown) => { shown = element; return { Close: () => { closes++; } }; },
    registerDeckyFullscreenPopupCancel: () => () => { unregisters++; },
  });
  openDeckyStandardModal({ title: "Pinned Achievements", renderContent: (_close: unknown, focus: () => boolean) => { focusClose = focus; return "notes"; } });
  assert.equal(shown.type, "native-confirm");
  assert.equal(shown.props.children, "notes", "no new content wrapper or focus owner");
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
});
