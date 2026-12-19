import assert from "node:assert/strict";
import test from "node:test";
import {
  formatSupportDiagnostic, readSupportDiagnostics, recordSupportDiagnostic, startSupportCapture, stopSupportCapture,
} from "../src/platform/decky/decky-support-diagnostics";

test("provider results preserve live success and failure independently of cache fallback", () => {
  recordSupportDiagnostic({ provider: "gog", operation: "provider-sync", outcome: "succeeded", durationMs: 42 }, true, true);
  const success = readSupportDiagnostics().providers.gog?.lastLiveSuccessAt;
  assert.ok(success);
  recordSupportDiagnostic({ provider: "gog", operation: "provider-sync", outcome: "failed", detail: "timeout" }, true);
  recordSupportDiagnostic({ provider: "gog", operation: "provider-sync", outcome: "cached" }, true);
  const result = readSupportDiagnostics().providers.gog;
  assert.equal(result?.last.outcome, "cached");
  assert.equal(result?.lastLiveSuccessAt, success);
  assert.equal(result?.lastFailure?.detail, "timeout");
  assert.equal(readSupportDiagnostics().events.length, 0);
});

test("capture omits private inputs and preserves useful outcomes", t => {
  startSupportCapture();
  t.after(stopSupportCapture);
  const privateValue = "https://example.test/?token=actual-secret";
  recordSupportDiagnostic({ provider: "psn", operation: "sign-in-browser", outcome: "started", step: privateValue,
    detail: "request-started", site: "sony-authorization", durationMs: 48, surface: "qam" });
  recordSupportDiagnostic({ provider: "psn", operation: "sign-in-browser", outcome: "failed", detail: "page-timeout",
    site: privateValue, attemptNo: 2 });
  recordSupportDiagnostic({ provider: "psn", operation: privateValue, outcome: "started" });
  stopSupportCapture();
  recordSupportDiagnostic({ provider: "psn", operation: "sign-in-browser", outcome: "succeeded", detail: "page-loaded" });
  const result = readSupportDiagnostics();
  assert.equal(result.capture, "stopped");
  assert.equal(result.events.length, 2);
  assert.match(formatSupportDiagnostic(result.events[0]!), /PlayStation Network · sign-in-browser · started · request-started · qam · sony-authorization · 48 ms/u);
  assert.doesNotMatch(JSON.stringify(result.events), /actual-secret|example\.test/u);
  assert.match(formatSupportDiagnostic(result.events[1]!), /failed · page-timeout · attempt 2/u);
});

test("capture automatically stops at 100 distinct checkpoints or three minutes", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  startSupportCapture();
  t.after(stopSupportCapture);
  for (let count = 0; count <= 100; count++) recordSupportDiagnostic({ operation: "achievement-view", outcome: "started", count });
  assert.equal(readSupportDiagnostics().capture, "full");
  assert.equal(readSupportDiagnostics().events.length, 100);
  startSupportCapture();
  t.mock.timers.tick(180_000);
  assert.equal(readSupportDiagnostics().capture, "timed-out");
  assert.equal(readSupportDiagnostics().events.length, 0);
});
