import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadLocalComponent } from "./helpers/render-decky-component";

test("GOG library and overlay distinguish completed games from incomplete or missing totals", () => {
  const { exports } = loadLocalComponent("src/platform/decky/providers/gog/achievements-style.tsx", {
    "../../assets/achievement-badge/gog.svg": "gog.svg",
    "../../assets/unlocked-lock.svg": "unlocked-lock.svg",
    "../../decky-native-achievement-dates": { NativeAchievementUnlockTime: () => null },
    "../../decky-native-console-style-preference": { createNativeConsoleStylePreference: () => ({
      subscribe: () => () => {}, read: () => true,
    }) },
    "@decky/ui": {},
  });
  for (const [surface, layout] of [["library", "expanded"], ["overlay", "compact"]]) {
    const model = { vecHighlight: [], vecAchievedHidden: [], nAchieved: 0, nTotal: 0 };
    assert.match(renderToStaticMarkup(createElement(exports.GogAchievementsStyle, { surface, model })),
      /data-ac-native-achievement-hero-anchor="gog"/u);
    const render = (nAchieved: number, nTotal: number) => renderToStaticMarkup(createElement(exports.GogHeroContent, {
      model: { ...model, nAchieved, nTotal }, layout, host: { title: "Test", pane: { ownerDocument: {} }, portrait: false },
    }));
    assert.match(render(3, 3), /class="ac-gog-complete"/u);
    assert.doesNotMatch(render(0, 0), /ac-gog-complete|<progress/u);
    assert.doesNotMatch(render(1, 3), /ac-gog-complete/u);
    assert.match(render(1, 3), /value="1" max="3"/u);
  }
});
