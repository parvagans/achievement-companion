import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as React from "react";
import ts from "typescript";

/** Execute the real TSX with explicit native/service boundaries supplied by each test. */
export function loadLocalComponent(file: string, overrides: Record<string, unknown> = {}, sourcePath?: string) {
  const path = resolve(file);
  const require = createRequire(path);
  const controls: any[] = [];
  const nativeControl = (tag: "div" | "button") => React.forwardRef<HTMLElement, any>((props, ref) => {
    controls.push({ ...props, attach: (node: HTMLElement) => { if (typeof ref === "function") ref(node); else if (ref) ref.current = node; } });
    return React.createElement(tag, Object.fromEntries(Object.entries(props).filter(([name]) =>
      !name.startsWith("on") && !["noFocusRing", "preferredFocus", "scrollOnFocus"].includes(name))), props.children);
  });
  const Focusable = nativeControl("div");
  const DialogButton = nativeControl("button");
  const exports: Record<string, any> = {};
  const compiled = ts.transpileModule(readFileSync(sourcePath ?? path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } });
  new Function("require", "exports", compiled.outputText)((name: string) => overrides[name]
    ?? (name === "@decky/ui" ? {
      DialogButton,
      Focusable,
      GamepadButton: { BUMPER_LEFT: 5, BUMPER_RIGHT: 6, TRIGGER_LEFT: 7, TRIGGER_RIGHT: 8, DIR_UP: 9, DIR_DOWN: 10, DIR_LEFT: 11, DIR_RIGHT: 12 },
      useQuickAccessVisible: () => true,
    } : require(name)), exports);
  return { exports, controls };
}
