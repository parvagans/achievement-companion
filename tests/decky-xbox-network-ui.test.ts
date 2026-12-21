import assert from "node:assert/strict";
import test from "node:test";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { nativeSteamText, type NativeSteamMessage } from "../src/platform/decky/native-localization";
import { projectXboxNetworkAchievements } from "../src/platform/decky/providers/xbox-network/projection";
import { loadLocalComponent } from "./helpers/render-decky-component";

test("Graphite Green separates Xbox progress from Gamerscore and toggles independently of Blades", () => {
  const preferences = new Map([["ac-xenia-native-achievement-style", "steam"]]);
  const { exports: storage } = loadLocalComponent("src/platform/decky/decky-native-console-style-preference.ts", {
    "./storage": {
      readDeckyStorageText: (key: string) => preferences.get(key),
      writeDeckyStorageTextPreservingExisting: (key: string, value: string) => preferences.set(key, value),
    },
  });
  const { exports: dates } = loadLocalComponent("src/platform/decky/decky-native-achievement-dates.tsx", {
    "./decky-native-achievement-actions": loadLocalComponent("src/platform/decky/decky-native-achievement-actions.tsx").exports,
    "./decky-settings": { useDeckySettings: () => ({ nativeSteamLanguage: "de" }) },
  });
  const { exports } = loadLocalComponent("src/platform/decky/providers/xbox-network/achievements-style.tsx", {
    "../../assets/achievement-badge/xbox-network-controller.svg": "xbox-network-controller.svg",
    "../../assets/unlocked-lock.svg": "unlocked-lock.svg",
    "../../decky-native-achievement-dates": dates,
    "../../decky-native-console-style-preference": storage,
    "@decky/ui": { Toggle: ({ value }: { value: boolean }) => createElement("button", { "aria-pressed": value }) },
  });
  const cover = "https://store-images.s-microsoft.com/image/game-cover";
  const latestTime = Date.parse("2026-08-31T12:06:00Z") / 1_000;
  const projection = projectXboxNetworkAchievements({
    achievements: [600, 400, 200, 25, 25, 25, 25].map((gamerscore, index) => ({
      id: String(index), title: index === 0 ? "Latest unlock example" : `Achievement ${index}`, description: "Earn it.",
      unlocked: index < 3, hidden: false, gamerscore, unlockedAt: index === 0 ? latestTime : undefined,
      rarityPercent: index === 0 ? 6.6 : undefined,
    })),
  }, { id: "41560817", title: "Test game", platforms: ["XboxSeries"], legacy: false, artworkUrl: cover });
  assert.ok(projection);
  assert.deepEqual(projection.gamerscore, { earned: 1_200, total: 1_300 });
  assert.deepEqual(projection.querySubsets, []);
  assert.equal(projection.model.vecHighlight[0]?.flAchieved, 6.6);
  const props = { projection, standardSummary: createElement("div", null, "Native score") };
  const render = (surface: string) => renderToStaticMarkup(createElement(exports.XboxNetworkAchievementsStyle, { ...props, surface }));

  for (const [surface, layout] of [["library", "expanded"], ["overlay", "compact"]]) {
    assert.match(render(surface), /data-ac-native-achievement-hero-anchor="xbox-network"/u);
    const renderHero = (artwork?: string, value = projection) => renderToStaticMarkup(createElement(exports.XboxNetworkHeroContent, {
      projection: value, layout, host: { title: "Test game", pane: {}, portrait: false, artwork },
    }));
    const hero = renderHero();
    assert.match(hero, /stroke-dasharray="92\.31 100"/u);
    assert.doesNotMatch(renderHero(undefined, { ...projection, gamerscore: { earned: 0, total: 0 } }), /ac-xbox-score-ring/u);
    assert.match(hero, new RegExp(`data-layout="${layout}"`, "u"));
    assert.match(hero, /value="3" max="7"><\/progress><span>42\.9%/u);
    assert.match(hero, /<strong>1,200 G<\/strong><span>\/ 1,300 G<\/span>/u);
    assert.match(hero, /<svg[^>]*data-ac-xbox-network-symbol=""/u);
    assert.ok(hero.includes(`class="ac-native-hero-art" src="${cover}"`));
    assert.ok(renderHero("data:image/png;base64,abc").includes(`class="ac-native-hero-art" src="${cover}"`));
    assert.match(renderHero("https://steamloopback.host/customimages/1.png"), /class="ac-native-hero-art" src="https:\/\/steamloopback\.host\/customimages\/1\.png"/u);
    assert.doesNotMatch(hero, /xbox-360|ac-native-hero-sets|data-ac-xenia-blade-metal/u);
    assert.match(renderHero(undefined, { ...projection, legacy: true }), /<svg[^>]*data-ac-xbox-network-symbol=""/u);
    assert.match(hero, /Latest unlock example/u);
    assert.match(hero, /<time[^>]*class="ac-native-achievement-unlock-time"[^>]*dateTime="2026-08-31T12:06:00\.000Z"[^>]*>.*31\.08\.26,/u);
    const undated = { ...projection, model: { ...projection.model,
      vecHighlight: projection.model.vecHighlight.map(row => ({ ...row, rtUnlocked: 0 })) } };
    assert.doesNotMatch(renderHero(undefined, undated), /ac-native-hero-latest/u);
  }
  let toggle: ((value: boolean) => void) | undefined;
  assert.match(renderToStaticMarkup(exports.renderXboxNetworkStyleToggle((label: string, value: boolean, onChange: (value: boolean) => void) => {
    toggle = onChange;
    return createElement("button", { "aria-pressed": value }, label);
  })), /Xbox style/u);
  toggle?.(false);
  assert.equal(preferences.get("ac-xbox-network-native-achievement-style"), "steam");
  assert.equal(preferences.get("ac-xenia-native-achievement-style"), "steam");
  for (const surface of ["library", "overlay"]) assert.equal(render(surface), "<div>Native score</div>");
  assert.match(renderToStaticMarkup(createElement(exports.XboxNetworkOverlayStyleToggle)), /aria-pressed="false"/u);
  toggle?.(true);
  assert.equal(preferences.get("ac-xbox-network-native-achievement-style"), "graphite-green");
  assert.match(render("overlay"), /data-ac-native-achievement-hero-anchor="xbox-network"/u);
});

test("OpenXBL setup uses a masked field and sends the key only on Save", async () => {
  const viewer = "76561198000000001";
  const actions = new Map<string, () => void>();
  const browserUrls: string[] = [];
  const browserFrames: FrameRequestCallback[] = [];
  const connections: string[] = [];
  const state: unknown[] = [];
  let modalClosed = false;
  let hook = 0;
  let input: ((event: { currentTarget: { value: string } }) => void) | undefined;
  const element = ({ children }: { children?: ReactNode }) => createElement("div", null, children);

  const { exports } = loadLocalComponent("src/platform/decky/providers/xbox-network/ui.tsx", {
    react: {
      useState(initial?: unknown) {
        const index = hook++;
        if (!(index in state)) state[index] = typeof initial === "function" ? initial() : initial;
        return [state[index], (next: unknown) => { state[index] = next; }];
      },
      useEffect: () => undefined,
    },
    "@decky/ui": {
      ButtonItem({ children, onClick, disabled }: { children: string; onClick: () => void; disabled?: boolean }) {
        if (!disabled) actions.set(children, onClick);
        return createElement("button", { disabled }, children);
      },
      Navigation: { NavigateToExternalWeb: (url: string) => {
        assert.ok(modalClosed, "browser must open after the settings dialog closes");
        browserUrls.push(url);
      } },
      Field: element,
      PanelSection: element, PanelSectionRow: element, ScrollPanel: element,
    },
    "@decky/api": { toaster: { toast: () => undefined } },
    "../../decky-credential-text-field": { getDeckyCredentialTextFieldMaskStyle: () => ({ WebkitTextSecurity: "disc" }) },
    "../../decky-modal-scroll": { deckyModalScrollNavigationProps: {} },
    "../../decky-native-achievement-jump": {},
    "../../decky-standard-modal": {},
    "../../decky-settings-dropdown": {},
    "../../decky-steam-shortcut-metadata": { readDeckySteamShortcutViewer: () => viewer },
    "../../decky-text-field": {
      DeckyTextField({ label, bIsPassword, onChange, value, style }: {
        label: string; bIsPassword: boolean; onChange: typeof input; value: string;
        style: React.CSSProperties;
      }) {
        input = onChange;
        return createElement("input", { "aria-label": label, type: bIsPassword ? "password" : "text", value, style, readOnly: true });
      },
    },
    "../../native-localization": {
      nativeSteamText: (key: NativeSteamMessage) => nativeSteamText(key, undefined, "en"),
    },
    "./library": {
      readXboxNetworkAccount: () => undefined,
      readHiddenXboxNetworkTitles: () => [],
      connectXboxNetworkAccount: async (_viewer: string, key: string) => { connections.push(key); return "ok"; },
    },
  });

  function render(): string {
    hook = 0;
    actions.clear();
    return renderToStaticMarkup(createElement(exports.XboxNetworkAccountControls, { closeAccountDialog: () => { modalClosed = true; } }));
  }

  assert.match(render(), /OpenXBL API key.*type="password"/u);
  assert.match(render(), /-webkit-text-security:disc/u);
  assert.equal(actions.has("Save API key"), false);
  assert.deepEqual(browserUrls, []);
  const oldFrame = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = callback => browserFrames.push(callback);
  try {
    actions.get("OpenXBL sign-in")?.();
    assert.ok(modalClosed);
    assert.deepEqual(browserUrls, []);
    browserFrames.shift()?.(0);
    assert.deepEqual(browserUrls, ["https://xbl.io/login"]);
  } finally { globalThis.requestAnimationFrame = oldFrame; }
  // Reopen the setup to enter the personal key returned by OpenXBL.
  render();
  input?.({ currentTarget: { value: "private-test-value" } });
  assert.deepEqual(connections, []);
  render();
  actions.get("Save API key")?.();
  await Promise.resolve();
  assert.deepEqual(connections, ["private-test-value"]);
  assert.doesNotMatch(render(), /private-test-value/u);
});
