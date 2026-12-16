import assert from "node:assert/strict";
import test from "node:test";
import { readNativeSteamRowProgress } from "../src/platform/decky/decky-native-steam-achievement-row-progress";

const text = (value: string) => ({ nodeType: 3, textContent: value });
const source = (fraction: string, label: readonly ReturnType<typeof text>[]) => ({
  previousElementSibling: { tagName: "SPAN", childNodes: label },
  style: { getPropertyValue: () => fraction },
});
const row = (...sources: unknown[]) => ({ querySelectorAll: () => sources }) as unknown as HTMLElement;

test("reads Steam personal progress without mistaking rarity or malformed values for it", () => {
  const rarity = source("0.524", [text("52.4%")]);
  const progress = source("0.65", [text("13"), text(" / "), text("20")]);
  assert.equal(readNativeSteamRowProgress(row(rarity, progress))?.fraction, .65);
  assert.equal(readNativeSteamRowProgress(row(rarity)), undefined);
  for (const fraction of ["", "NaN", "-0.01", "1.01"]) {
    const invalid = row(source(fraction, [text("13 / 20")]));
    assert.equal(readNativeSteamRowProgress(invalid), undefined);
  }
  const empty = row(source("0", [text("0 / 20")]));
  const complete = row(source("1", [text("2 000 / 2 000")]));
  assert.equal(readNativeSteamRowProgress(empty)?.fraction, 0);
  assert.equal(readNativeSteamRowProgress(complete)?.fraction, 1);
});
