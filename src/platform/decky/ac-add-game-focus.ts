import { readDeckyGamepadNavigationTrees } from "./decky-gamepad-navigation";

interface LibraryTree {
  m_window?: Window;
  m_context?: {
    m_LastActiveFocusNavTree?: LibraryTree;
    BIsActive?(): boolean;
    SetActive?(active: boolean, owner: Window): void;
  };
  GetLastFocusedNode?(): { Element?: HTMLElement; BTakeFocus?(): boolean } | undefined;
}

// Closing a modal over Quick Access can leave Steam's library tree inactive
// even after Steam has chosen Play. Resume that selection, never pick a button.
export function acResumeLibraryFocus(owner: Window, route: string): void {
  const deadline = owner.performance.now() + 1200;
  let arrived = false;
  function resume() {
    if (owner.closed || owner.performance.now() >= deadline) return;
    if (globalThis.location.pathname.replace(/^\/routes\//u, "/") === route) {
      arrived = true;
      const trees = readDeckyGamepadNavigationTrees();
      if (!Array.isArray(trees)) return;
      const tree = (trees as LibraryTree[]).find(t =>
        t.m_window === owner && t.m_context?.m_LastActiveFocusNavTree === t);
      const node = tree?.GetLastFocusedNode?.();
      const target = node?.Element;
      if (target?.isConnected && target.getAttribute("role") === "button") {
        const context = tree?.m_context;
        if (context?.BIsActive?.() === false && !owner.document.hidden) {
          if (!owner.document.hasFocus()) owner.focus();
          context.SetActive?.(true, owner);
          node?.BTakeFocus?.();
        }
        return;
      }
    } else if (arrived) return;
    owner.requestAnimationFrame(resume);
  }
  owner.requestAnimationFrame(resume);
}
