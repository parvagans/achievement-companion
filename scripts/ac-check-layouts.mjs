import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

// Use the override for portable Chromium builds and CI. Some Edge versions
// exit successfully without returning --dump-dom when also saving a screenshot.
const candidates = [
  ...[process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA]
    .filter(Boolean).map(root => join(root, "Google/Chrome/Application/chrome.exe")),
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
];
const browser = process.env.AC_LAYOUT_BROWSER || candidates.find(file => existsSync(file));
if (!browser) throw Error("Set AC_LAYOUT_BROWSER to a Chrome or Chromium executable to check layouts.");

function check(name, args) {
  const result = spawnSync(process.execPath, ["--import", "tsx", ...args], {
    env: { ...process.env, AC_LAYOUT_BROWSER: browser },
    encoding: "utf8", maxBuffer: 8 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    console.error(name, result.stdout, result.stderr);
    process.exitCode = 1;
  } else console.log("Passed", name);
}

check("browser-only settings and store tests", [
  "--experimental-test-module-mocks", "--test",
  "tests/decky-appearance-settings.test.ts", "tests/decky-public-store-text.test.ts",
]);
for (const name of [
  "modal-close-layout", "pinned-card-layout", "qam-enhancements-layout", "qam-header-layout", "ac-progress-layout",
  "native-console-achievement-focus", "native-playstation-hero",
]) check(name, ["scripts/check-" + name + ".mts"]);
