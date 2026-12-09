import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

/** Render the real header; substitute only the native Decky boundary and scroll/observer effects. */
export function renderCompactProfileHeader({ provider = "Steam", native = false, avatar, focused = false, currentGame = false, quietSection = false, homeTitle, sourcePath, onActivate = () => {}, onCancel = () => {}, onFocused = () => {}, onActivated = () => {}, onOpenPinned = () => {} }: {
  provider?: string; native?: boolean; avatar?: string; focused?: boolean; currentGame?: boolean; quietSection?: boolean; homeTitle?: string; sourcePath?: string;
  onActivate?: () => void; onCancel?: () => void; onFocused?: (node: HTMLElement) => void; onActivated?: (node: HTMLElement) => void; onOpenPinned?: (node: HTMLDivElement) => void;
} = {}) {
  const file = resolve("src/platform/decky/decky-compact-profile-header.tsx");
  const require = createRequire(file);
  let control: Record<string, any> = {};
  let nativeGroup: Record<string, any> = {};
  let pinnedControl: Record<string, any> = {};
  let pinnedRef: React.ForwardedRef<HTMLDivElement>;
  let controlRef: React.ForwardedRef<HTMLDivElement>;
  const Focusable = React.forwardRef<HTMLDivElement, any>((props, ref) => {
    if (props["data-ac-native-compact-profile-header"]) nativeGroup = props;
    if (props["aria-label"] === "Pinned Achievements") { pinnedControl = props; pinnedRef = ref; }
    else if (props.role === "button") { control = props; controlRef = ref; }
    return React.createElement("div", Object.fromEntries(Object.entries(props).filter(([key]) =>
      !key.startsWith("on") && !["preferredFocus", "noFocusRing"].includes(key))), props.children);
  });
  class NativeControlNode {
    constructor(readonly id: string) {}
  }
  const DialogButton = React.forwardRef<HTMLDivElement, any>((props, ref) => {
    if (props["aria-label"] === "Pinned Achievements") { pinnedControl = props; pinnedRef = ref; }
    else { control = props; controlRef = ref; }
    return React.createElement("button", { "aria-label": props["aria-label"] }, props.children);
  });
  const PanelSection = ({ title, children }: { title: string; children: React.ReactNode }) =>
    React.createElement("section", null, React.createElement("h2", null, title), children);
  const nativeModule = "./decky-native-provider-menu-button";
  const localRequire = (name: string) => {
    if (name === "@decky/ui") return { DialogButton, Focusable, PanelSection };
    if (name === nativeModule) return loadComponent(require.resolve(nativeModule));
    if (name === "./decky-focus-scroll") {
      return { scrollDeckyFocusTargetIntoView: () => {}, scrollDeckyFocusTargetToTop: () => {} };
    }
    if (name === "./decky-visual-focus-state") return { useDeckyVisualFocusState: () => {} };
    if (name === "react") return { ...React, useState: (value: unknown) => React.useState(typeof value === "boolean" ? focused : value) };
    return require(name);
  };
  function loadComponent(path: string): Record<string, React.ComponentType<any>> {
    const compiled = ts.transpileModule(readFileSync(path, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    });
    const exports: Record<string, React.ComponentType<any>> = {};
    new Function("require", "exports", "HTMLElement", "HTMLDivElement", compiled.outputText)(
      localRequire, exports, NativeControlNode, NativeControlNode,
    );
    return exports;
  }
  const { DeckyCompactProfileHeader } = loadComponent(sourcePath ?? file);
  const html = renderToStaticMarkup(React.createElement(DeckyCompactProfileHeader!, {
    identity: { displayName: "Account name must not appear visually", ...(avatar ? { avatarUrl: avatar } : {}) },
    providerName: provider, refreshedAt: undefined, currentGame, quietSection, homeTitle, native, onActivate, onCancel,
    targetProps: { preferredFocus: true, onFocused, onActivated },
    pinnedTargetProps: { preferredFocus: false, onFocused, onActivated }, onOpenPinned,
  }));
  function attachRef(ref: React.ForwardedRef<HTMLDivElement>, node: HTMLDivElement): void {
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
  }
  return {
    html, control, pinnedControl, nativeGroup,
    nativeTarget: (id: string) => new NativeControlNode(id) as HTMLDivElement,
    attachPinned: (node: HTMLDivElement) => { attachRef(pinnedRef, node); },
    attach: (node: HTMLDivElement) => { attachRef(controlRef, node); },
  };
}
