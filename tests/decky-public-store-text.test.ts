import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { readPublicStoreText } from "../src/platform/decky/decky-public-store-text";

test("store text ignores missing values and caps long descriptions", () => {
  assert.equal(readPublicStoreText(null), undefined);
  assert.equal(readPublicStoreText("   "), undefined);
  assert.equal(readPublicStoreText("  Polski tekst  "), "Polski tekst");
  assert.equal(readPublicStoreText("a".repeat(1300))?.length, 1200);
});

test("store markup becomes plain text with one decoding pass", { skip: !process.env.AC_LAYOUT_BROWSER }, () => {
  const dir = mkdtempSync(join(tmpdir(), "ac-store-text-"));
  try {
    const file = join(dir, "index.html");
    writeFileSync(file, `<!doctype html><meta charset="utf-8"><body><script>
      const read = ${readPublicStoreText.toString()};
      const values = [
        read("<p>One &amp; two</p><p>It&#39;s <b>three</b></p>"),
        read("A &amp;#39; B"), read("&lt;b&gt;"), read("2 < 3"),
        read("<style>ignored</style>First<br>Second")
      ];
      document.title = JSON.stringify(values) === JSON.stringify(["One & two It's three", "A &#39; B", "<b>", "2 < 3", "First Second"]) ? "PASS" : JSON.stringify(values);
    </script>`);
    const result = spawnSync(process.env.AC_LAYOUT_BROWSER!, ["--headless", "--disable-gpu",
      "--disable-background-networking", "--no-first-run", "--user-data-dir=" + join(dir, "profile"),
      "--dump-dom", pathToFileURL(file).href], { encoding: "utf8", windowsHide: true, timeout: 45000 });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /<title>PASS<\/title>/u);
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});
