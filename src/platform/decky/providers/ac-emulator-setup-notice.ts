import { createElement } from "react";

// Subscribe to the provider even when the progress badge is disabled. A pending
// lookup can turn into a setup prompt without the Steam page rendering again.
export function createEmulatorSetupNotice(
  useStatus: (appId: string) => { readonly setupNotice?: string } | undefined,
) {
  function EmulatorSetupNotice({ appId }: { appId: number }) {
    const message = useStatus(String(appId))?.setupNotice;
    if (!message) return null;
    return createElement("div", {
      "data-ac-emulator-setup": appId, role: "status",
      style: {
        position: "absolute", bottom: "100%", right: 0, maxWidth: "48vw", margin: "0 2.8vw 8px",
        boxShadow: "0 2px 6px #0006",
        padding: "8px 12px", borderRadius: 5, borderLeft: "3px solid #68cfff",
        background: "#142a43", color: "#f1f7ff", fontSize: 14, lineHeight: 1.3,
        pointerEvents: "none", overflowWrap: "anywhere",
      },
    }, createElement("style", null, "div:has(> [data-ac-emulator-setup]) { position: relative; }"), message);
  }

  return (appId: number) => createElement(EmulatorSetupNotice, { appId, key: "ac-emulator-setup-" + appId });
}
