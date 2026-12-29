import assert from "node:assert/strict";
import test from "node:test";
import { loadLocalComponent } from "./helpers/render-decky-component";

function mockLink(mode: "delay" | "changed" | "account" | "saved") {
  let viewer = "A";
  const calls: string[] = [];
  const identity = { serial: "BLUS30443" };
  const { linkNewDisc } = loadLocalComponent("src/platform/decky/decky-optical-disc-match.ts", {
    "./native-localization": {}, "./decky-account-revision": {}, "./decky-diagnostic-logger": {},
    "./decky-steam-shortcut-metadata": { readDeckySteamShortcutViewer: () => viewer },
    "./decky-backend-bridge": {
      callDeckyBackendMethod: async (method: string, payload: Record<string, string>) => {
        assert.equal(method, "optical_disc_match");
        assert.equal(payload.steamId64, "A");
        assert.equal(payload.appId, "3397000123");
        calls.push(payload.operation!);
        if (payload.operation === "save") {
          assert.equal(payload.proof, "verified");
          return { status: "saved" };
        }
        assert.equal(payload.expectedIdentity, identity);
        if (mode === "delay" && calls.length === 1) return { reason: "shortcut-unrecognized" };
        if (mode === "changed") return { reason: "drive-changed" };
        if (mode === "account") viewer = "B";
        return { status: "verified", proof: "verified", saved: mode === "saved" ? identity : undefined };
      },
    },
  }).exports;
  return { calls, link: () => linkNewDisc(3397000123, "A", identity) };
}

test("disc linking waits for Steam to persist the shortcut before saving the verified identity", async () => {
  const mock = mockLink("delay");
  assert.equal(await mock.link(), true);
  assert.deepEqual(mock.calls, ["probe", "probe", "save"]);
});

test("disc linking leaves existing, changed and other account matches alone", async () => {
  for (const mode of ["saved", "account", "changed"] as const) {
    const mock = mockLink(mode);
    assert.equal(await mock.link(), false);
    assert.deepEqual(mock.calls, ["probe"]);
  }
});
