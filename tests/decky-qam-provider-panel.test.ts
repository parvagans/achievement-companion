import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement, type ElementType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ACHIEVEMENT_COMPANION_THEME_OPTIONS } from "../src/core/settings";
import { getDeckyQamProviderPalette } from "../src/platform/decky/decky-qam-provider-palette";
import { loadLocalComponent } from "./helpers/render-decky-component";

const providerMenu = "src/platform/decky/decky-qam-provider-menu-row.tsx";
const loadPanel = () => loadLocalComponent(providerMenu, {
  "./decky-qam-provider-fonts": { qamProviderFontFaces: "" },
});

test("the launcher only shows configured accounts and starts on Add provider for a fresh install", () => {
  const launcher = readFileSync("src/platform/decky/bootstrap.tsx", "utf8");
  assert.match(launcher, /enabledProviders\.filter\(provider => provider\.enabled && provider\.connected\)/u);
  assert.match(launcher, /\{psnStatus !== "disconnected" && <ProviderLauncherCard[\s\S]*?providerId="playstation"/u);
  assert.match(launcher, /label=\{t\("qamAddProvider"\)\}\s*preferredFocus=\{noConfiguredProviders\}[\s\S]*?chooseProvider: true/u);
});

test("the launcher groups the clip library and settings between the same section dividers", () => {
  const launcher = readFileSync("src/platform/decky/bootstrap.tsx", "utf8");
  assert.match(launcher, /<DeckyQamMenuDivider \/>\s*<DeckyQamProviderGroup label=\{t\("clipsTitle"\)\}[^>]*>\s*<DeckyAchievementClipsButton \/>\s*<DeckyAchievementClipSettings preferences=\{settings\.achievementClips\} \/>\s*<\/DeckyQamProviderGroup>\s*<DeckyQamMenuDivider \/>/u);
});

test("the themed provider group preserves the Decky focus targets and controller activation", () => {
  const { exports, controls } = loadPanel();
  const opened: string[] = [];
  const row = (label: string, preferredFocus = false) => createElement(exports.DeckyQamProviderMenuRow as ElementType, {
    label,
    preferredFocus,
    icon: null,
    provider: label === "Steam",
    onSelect: () => opened.push(label),
  });
  const markup = renderToStaticMarkup(createElement(
    exports.DeckyQamProviderGroup as ElementType, { label: "Providers", palette: "ac-blue" },
    row("Steam", true), row("Add provider"),
  ));
  assert.match(markup, /data-ac-qam-provider-list[\s\S]*aria-label="Steam"[\s\S]*data-ac-qam-provider-menu-row="provider"[\s\S]*Add provider/u);
  assert.doesNotMatch(markup, /Configured|Set up|Reconnect|ac-qam-menu-status/u);
  assert.equal(controls[0]?.preferredFocus, true);
  assert.equal(controls[1]?.preferredFocus, false);
  controls[0]?.onActivate();
  controls[1]?.onActivate();
  assert.deepEqual(opened, ["Steam", "Add provider"]);
});

test("the native Steam theme retains its own provider layout", () => {
  const { exports } = loadPanel();
  const markup = renderToStaticMarkup(createElement(
    exports.DeckyQamProviderGroup as ElementType, { label: "Providers", palette: "ac-steam-decky" },
    createElement("button", null, "Steam"),
  ));
  assert.equal(markup, "<button>Steam</button>");
});

function luminance(color: string): number {
  const [red, green, blue] = [1, 3, 5].map(offset => {
    const channel = Number.parseInt(color.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return red! * 0.2126 + green! * 0.7152 + blue! * 0.0722;
}

test("provider text and focus rings maintain contrast across the supported palettes", () => {
  for (const theme of ACHIEVEMENT_COMPANION_THEME_OPTIONS) {
    const palette = getDeckyQamProviderPalette(theme) as Record<string, string>;
    const value = (role: string) => luminance(palette[`--ac-provider-${role}`]!);
    for (const background of ["surface", "raised", "focused"]) {
      for (const foreground of ["ink", "ink-soft", "ink-quiet", "success", "warning"]) {
        const colors = [value(background), value(foreground)];
        const ratio = (Math.max(...colors) + 0.05) / (Math.min(...colors) + 0.05);
        assert.ok(ratio >= 4.5, `${theme} ${foreground} on ${background}: ${ratio}`);
      }
    }
  }
});
