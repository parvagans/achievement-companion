import assert from "node:assert/strict";
import test from "node:test";
import { matchDeckyNetworkShortcut as match } from "../src/platform/decky/decky-network-shortcut-match";

test("PSN recognizes Asobi's desktop and Steam launchers alongside chiaki-ng and PXPlay", () => {
  const commandLines = [
    { strShortcutExe: '"/home/deck/My Steam Library/steamapps/common/Asobi/asobideck"' },
    { strShortcutExe: String.raw`"D:\Steam Library\steamapps\common\Asobi\asobideck.exe"` },
    { strShortcutExe: '"/home/deck/Applications/Asobi.AppImage"' },
    { strShortcutExe: '"/usr/bin/steam"', strShortcutLaunchOptions: "-applaunch 4505440 --other 5120830" },
    { strShortcutExe: '"C:\\Steam\\Steam.exe" -applaunch=4534740' },
    { strShortcutExe: '"/usr/bin/xdg-open"', strShortcutLaunchOptions: '"steam://rungameid/4505440"' },
    { strShortcutExe: "/usr/bin/flatpak", strShortcutLaunchOptions: "run --file-forwarding io.github.streetpea.Chiaki4deck" },
    { strShortcutExe: "/usr/bin/flatpak", strShortcutLaunchOptions: "run --command=chiaki io.github.streetpea.Chiaki4deck" },
    { strShortcutExe: '"/home/deck/Applications/chiaki-ng-v1.9.9-linux-x86_64.AppImage"' },
    { strShortcutExe: '"/home/deck/Applications/PXPlay-linux-x86_64.AppImage"' },
    { strShortcutExe: '"/usr/bin/bash"', strShortcutLaunchOptions: '-lc \'exec "/home/deck/My Files/Asobi/asobideck"\'' },
    { strShortcutExe: "./wrapper", strShortcutStartDir: '"/mnt/SD/steamapps/common/Asobi Remote Play Playtest/"' },
    { strShortcutExe: '"/home/deck/Applications/Asobi-Deck.AppImage"' },
    { strShortcutExe: "/usr/bin/steam", strShortcutLaunchOptions: "--applaunch=4505440" },
    { strShortcutExe: "./wrapper", tags: ["Favorites", "Asobi: Remote Play"] },
  ];
  for (const command of commandLines) {
    assert.deepEqual(match(command, "A PlayStation game"), { provider: "psn", title: "A PlayStation game" }, JSON.stringify(command));
  }
});

test("Xbox recognizes native remote clients, valid Cloud Gaming links and localized Remote Play", () => {
  const commandLines = [
    { strShortcutExe: "/home/deck/Steam/steamapps/common/Studio08/linux/xbplay/net.studio08.xbplay" },
    { strShortcutExe: String.raw`"D:\Steam\steamapps\common\Studio08\XBPlay Remote Play for Xbox.exe"` },
    { strShortcutExe: "/usr/bin/flatpak", strShortcutLaunchOptions: "run net.studio08.xbplay" },
    { strShortcutExe: "/usr/bin/flatpak", strShortcutLaunchOptions: "run io.github.unknownskl.Greenlight" },
    { strShortcutExe: "/home/deck/Applications/Greenlight-2.3.1.AppImage" },
    { strShortcutExe: "/usr/bin/steam", strShortcutLaunchOptions: "-applaunch 2693120" },
    { strShortcutExe: "/usr/bin/steam", strShortcutLaunchOptions: "-applaunch 5120830" },
    { strShortcutExe: "steam://launch/2693120/dialog" },
    { strShortcutExe: "/usr/bin/flatpak", strShortcutLaunchOptions: 'run com.microsoft.Edge --app="https://play.xbox.com/products/TEST/game"' },
    { strShortcutExe: "/usr/bin/chromium", strShortcutLaunchOptions: "--kiosk https://www.xbox.com/pl-PL/play/games/test?lang=pl" },
    { strShortcutExe: "/usr/bin/xdg-open", strShortcutLaunchOptions: '"https://www.xbox.com/de-DE/remoteplay"' },
  ];
  for (const command of commandLines) {
    assert.deepEqual(match(command, "An Xbox game"), { provider: "xbox-network", title: "An Xbox game" }, JSON.stringify(command));
  }
});

test("unrelated launches and lookalike names stick to their existing provider", () => {
  const unrelated = [
    '/usr/bin/flatpak run org.libretro.RetroArch "/roms/asobi.iso"',
    '"/home/deck/Applications/Asobi Logo.png"',
    "/usr/bin/not-asobideck",
    "/usr/bin/greenlight-tool",
    "/usr/bin/steam -applaunch 45054401",
    "/usr/bin/editor -applaunch 4505440",
    "/usr/bin/editor --game=4505440",
    "/usr/bin/editor --title Asobi",
    "/usr/bin/editor --title Greenlight",
    "https://play.xbox.com.example.org/products/test",
    "https://play.xbox.com@other.example/products/test",
    "https://user@play.xbox.com/products/test",
    "https://www.xbox.com/en-US/games/store/test",
    "https://www.xbox.com/en-US/playground",
    "https://example.org/pxplay",
    "https://example.org/?next=https://play.xbox.com/products/test",
    "http://play.xbox.com/products/test",
    '"/home/deck/Library/Asobi/asobi-lookalike.exe"',
  ];
  for (const launchOptions of unrelated) {
    assert.equal(match({ strShortcutLaunchOptions: launchOptions }, "Asobi game"), undefined, launchOptions);
  }
  assert.equal(match({ strShortcutExe: "asobideck", strShortcutLaunchOptions: '"https://play.xbox.com/"' }, "Game"), undefined);
  assert.equal(match({ strShortcutExe: "asobideck", strShortcutLaunchOptions: '"https://play.xbox.com/"' }, "PSN - Game"), undefined);
});

test("existing intentional names work, while known launchers take precedence", () => {
  for (const prefix of ["PSN", "PS3", "PS4", "PS5"]) {
    assert.deepEqual(match({}, ` ${prefix} — Example `), { provider: "psn", title: "Example" });
  }
  assert.deepEqual(match({}, "Xbox: Example"), { provider: "xbox-network", title: "Example" });
  assert.deepEqual(match({ strShortcutExe: "asobideck" }, "PS5 - Game"), { provider: "psn", title: "Game" });
  assert.deepEqual(match({ strShortcutExe: "asobideck" }, "Xbox: Game"), { provider: "psn", title: "Xbox: Game" });
  assert.equal(match({}, "PSN -  "), undefined);
});
