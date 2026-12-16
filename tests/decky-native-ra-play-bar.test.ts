import assert from "node:assert/strict";
import test from "node:test";
import { createElement, forwardRef, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { nativeSteamText, type NativeSteamLocale } from "../src/platform/decky/native-localization";
import { loadLocalComponent } from "./helpers/render-decky-component";

test("Gaming Mode adds scoped achievement and optical disc actions while preserving Steam's controls", () => {
  const actions = loadLocalComponent("src/platform/decky/decky-native-achievement-actions.tsx");
  const rowStyles = { ActionRow: "action-row", ActionButtonAndStatusPanel: "play", AppButtons: "steam-controls" };
  const menuStyles = { MenuButton: "steam-button", MiniAchievements: "steam-achievements", ControllerConfigButton: "steam-controller" };
  const routes: string[] = [];
  const buttons: Record<string, unknown>[] = [];
  const discReads: string[] = [];
  const psnMatches: number[] = [];
  const xboxMatches: number[] = [];
  let canMatchCurrentDisc: (() => boolean) | undefined;
  let dialogClosed = 0;
  let psnDialogClosed = 0;
  let xboxDialogClosed = 0;
  let opticalShortcutCurrent = true;
  let eligible = true;
  let locale: NativeSteamLocale = "en";
  let viewer = "76561198000000001";

  interface RowProps {
    overview: { appid: number };
    details?: { unAppID: number };
    hasNative?: boolean;
  }
  const NativePanel = (props: Record<string, unknown>) => {
    if (props["focusable"]) buttons.push(props);
    return createElement(props["role"] === "button" ? "button" : "div", {
      className: props["className"], "aria-label": props["aria-label"],
    }, props["children"] as ReactNode);
  };
  const playBar = forwardRef<HTMLElement, RowProps>((props, _ref) => createElement(NativePanel, { className: rowStyles.ActionRow }, [
    createElement("button", { key: "play", className: rowStyles.ActionButtonAndStatusPanel }, "Play"),
    createElement("div", { key: "controls", className: rowStyles.AppButtons }, [
      createElement("button", { key: "manage" }, "Manage"),
      props.hasNative ? createElement("button", { key: "steam", className: menuStyles.MiniAchievements }, { pl: "Osiągnięcia Steam", de: "Steam-Erfolge", es: "Logros de Steam", en: "Steam achievements" }[locale]) : null,
    ]),
  ])) as unknown as { render(props: RowProps, ref: null): ReactNode };
  const overlayIcon = () => createElement("span", null, "Steam trophy");
  const { exports } = loadLocalComponent("src/platform/decky/decky-native-ra-play-bar.tsx", {
    "@decky/ui": {
      findModuleExport: (predicate: (value: unknown, name: string) => boolean) =>
        predicate(overlayIcon, "OverlayAchievements") ? overlayIcon : undefined,
      createModuleMapping: (predicate: (value: unknown) => boolean) =>
        new Map([rowStyles, menuStyles].filter(predicate).map((styles, index) => [index, styles])),
      afterPatch: (target: typeof playBar, name: "render", handler: (args: unknown[], native: ReactNode) => ReactNode) => {
        const original = target[name];
        target[name] = (props, ref) => handler([props, ref], original(props, ref));
        return { unpatch: () => { target[name] = original; } };
      },
    },
    "./decky-native-achievement-actions": actions.exports,
    "./decky-native-achievement-jump": {
      openNativeSteamAchievements: ({ appId }: { appId: number }) => routes.push(`/library/app/${appId}/achievements/my/individual`),
      restoreNativeAchievementJumpReturn: () => undefined,
    },
    "./native-localization": { nativeSteamText: (key: Parameters<typeof nativeSteamText>[0]) => nativeSteamText(key, undefined, locale) },
    "./decky-native-optical-disc-dialog": {
      openDeckyNativeOpticalDiscMatchDialog(appId: string, isCurrent: () => boolean, onClose: () => void) {
        discReads.push(appId);
        canMatchCurrentDisc = isCurrent;
        return () => {
          dialogClosed += 1;
          onClose();
        };
      },
    },
    "./decky-steam-shortcut-metadata": { readDeckySteamShortcutViewer: () => viewer },
    "./decky-steam-gamepad-focus": { requestDeckySteamGamepadFocusAfterMount: () => undefined },
    "./providers/playstation/shortcut-controls": {
      PsnPlayStationSymbol: () => createElement("span", { "data-ac-psn-symbol": true }),
      openPsnTitleMatch(shortcut: { appId: number }, _readShortcut: unknown, onClose: () => void) {
        psnMatches.push(shortcut.appId);
        return () => { psnDialogClosed += 1; onClose(); };
      },
    },
    "./providers/xbox-network/ui": {
      XboxNetworkSymbol: () => createElement("span", { "data-ac-xbox-network-symbol": true }),
      openXboxNetworkTitleMatch(shortcut: { appId: number }, _readShortcut: unknown, onClose: () => void) {
        xboxMatches.push(shortcut.appId);
        return () => { xboxDialogClosed += 1; onClose(); };
      },
    },
  });

  const render = (appId: number, detailsAppId = appId, hasNative = false) =>
    renderToStaticMarkup(playBar.render({ overview: { appid: appId }, details: { unAppID: detailsAppId }, hasNative }, null));
  const isEligible = (appId: number) => eligible && appId === 77;
  assert.equal(exports.installNativeRaPlayBarAchievementAction({ render: () => null }, isEligible), undefined);
  const patch = exports.installNativeRaPlayBarAchievementAction(
    playBar,
    isEligible,
    (appId: number) => opticalShortcutCurrent && appId === 88,
    (appId: number) => appId === 99 ? { appId, viewer, title: "PlayStation game" } : undefined,
    (appId: number) => appId === 100 ? { appId, viewer, title: "Xbox game" } : undefined,
  );
  assert.ok(patch);
  assert.match(render(77), /Play.*aria-label="Achievements".*Steam trophy.*Manage/u);
  assert.doesNotMatch(render(620), /Steam trophy|Disc Match/u);
  assert.doesNotMatch(render(77), /Disc Match/u);
  assert.match(render(88), /Play.*aria-label="Disc Match".*ac-optical-disc-icon.*Manage/u);
  assert.doesNotMatch(render(88), /Steam trophy/u);
  assert.doesNotMatch(render(88, 77), /Disc Match/u);
  assert.match(render(99), /Play.*aria-label="PlayStation Trophies".*data-ac-psn-symbol="true".*Manage/su);
  assert.match(renderToStaticMarkup(playBar.render({ overview: { appid: 99 } }, null)), /aria-label="PlayStation Trophies"/u);
  assert.doesNotMatch(render(99, 77), /PlayStation Trophies/u);
  assert.doesNotMatch(render(88), /PlayStation Trophies/u);
  const psnButton = buttons.find(button => button["aria-label"] === "PlayStation Trophies");
  const activatePsn = psnButton?.["onActivate"] as () => void;
  assert.equal(psnButton?.["onClick"], activatePsn);
  activatePsn();
  activatePsn();
  assert.deepEqual(psnMatches, [99]);
  const xboxLabel = nativeSteamText("xboxNetworkAchievements", undefined, "en");
  assert.match(render(100), /data-ac-xbox-network-symbol="true"/u);
  assert.doesNotMatch(render(99), /data-ac-xbox-network-symbol/u);
  const xboxButton = buttons.find(button => button["aria-label"] === xboxLabel);
  const activateXbox = xboxButton?.["onActivate"] as () => void;
  assert.equal(xboxButton?.["onClick"], activateXbox);
  activateXbox();
  activateXbox();
  assert.deepEqual(xboxMatches, [100]);
  const discButton = buttons.find((button) => button["aria-label"] === "Disc Match");
  assert.equal(discButton?.["focusable"], true);
  assert.equal(discButton?.["onOKActionDescription"], "Read Inserted Disc");
  const activateDisc = discButton?.["onActivate"] as () => void;
  assert.equal(discButton?.["onClick"], activateDisc);
  activateDisc();
  activateDisc();
  assert.deepEqual(discReads, ["88"], "Steam's click and D-pad activation open one read dialog");
  assert.equal(canMatchCurrentDisc?.(), true);
  viewer = "76561198000000002";
  assert.equal(canMatchCurrentDisc?.(), false, "a dialog cannot save after the Steam account changes");
  viewer = "76561198000000001";
  opticalShortcutCurrent = false;
  assert.equal(canMatchCurrentDisc?.(), false, "a dialog cannot save after its optical route changes");
  assert.doesNotMatch(render(77, 620), /Steam trophy/u);
  assert.match(render(77, 77, true), /Steam achievements/u);
  assert.doesNotMatch(render(77, 77, true), /Steam trophy/u);
  assert.equal(buttons[0]?.["focusable"], true, "Steam must be able to land on the shortcut with the D-pad");
  const activate = buttons[0]?.["onActivate"] as () => void;
  assert.equal(buttons[0]?.["onClick"], activate, "controller and pointer open the same Steam route");
  activate();
  assert.deepEqual(routes, ["/library/app/77/achievements/my/individual"]);
  eligible = false;
  activate();
  assert.equal(routes.length, 1, "stale actions cannot open another game's route");
  eligible = true;
  opticalShortcutCurrent = true;
  locale = "pl";
  assert.match(render(77), /aria-label="Osiągnięcia".*Steam trophy/u);
  assert.match(render(77, 77, true), /Osiągnięcia Steam/u);
  assert.doesNotMatch(render(77, 77, true), /Steam trophy/u);
  assert.doesNotMatch(render(620, 620, true), /Steam trophy/u);
  assert.match(render(88), /aria-label="Dopasowanie płyty"/u);
  assert.equal(buttons.at(-1)?.["onOKActionDescription"], "Odczytaj włożoną płytę");
  locale = "de";
  assert.match(render(77), /aria-label="Erfolge".*Steam trophy/u);
  assert.match(render(77, 77, true), /Steam-Erfolge/u);
  assert.doesNotMatch(render(77, 77, true), /Steam trophy/u);
  assert.doesNotMatch(render(620, 620, true), /Steam trophy/u);
  assert.match(render(88), /aria-label="Disc zuordnen"/u);
  assert.equal(buttons.at(-1)?.["onOKActionDescription"], "Eingelegte Disc lesen");
  locale = "es";
  assert.match(render(77), /aria-label="Logros".*Steam trophy/u);
  assert.match(render(77, 77, true), /Logros de Steam/u);
  assert.doesNotMatch(render(77, 77, true), /Steam trophy/u);
  assert.doesNotMatch(render(620, 620, true), /Steam trophy/u);
  assert.match(render(88), /aria-label="Vincular disco"/u);
  assert.equal(buttons.at(-1)?.["onOKActionDescription"], "Leer el disco insertado");
  locale = "en";
  patch.unpatch();
  assert.equal(dialogClosed, 1, "unloading the integration dismisses an open disc dialog");
  assert.equal(psnDialogClosed, 1, "unloading the integration dismisses the PlayStation title dialog");
  assert.equal(xboxDialogClosed, 1, "unloading the integration dismisses the Xbox title dialog");
  assert.doesNotMatch(render(88), /Disc Match/u);
  assert.doesNotMatch(render(77), /Steam trophy/u);
});
