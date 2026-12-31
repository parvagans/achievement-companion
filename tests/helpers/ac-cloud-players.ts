import assert from "node:assert/strict";
import { createElement, useRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { CloudPlayer, PlayerCommand, PlayerResult } from "../../src/platform/decky/ac-cloud-players";
import * as messages from "../../src/platform/decky/native-localization";
import { loadLocalComponent } from "./render-decky-component";

export const ownId = "AC-11111111111111111111";
export const player: CloudPlayer = { id: "AC-22222222222222222222", name: "OtherPlayer", relation: "none", muted: false };

type Options = {
  name?: string | null;
  entries?: CloudPlayer[];
  locale?: messages.NativeSteamLocale;
  lookup?: (query: string) => Promise<PlayerResult>;
};

export function playersView({ name = "MyName", entries = [], locale = "en", lookup }: Options = {}) {
  const calls: PlayerCommand[] = [];
  const slots: unknown[] = [];
  const effects: (() => void)[] = [];
  let cursor = 0;
  let input: (value: string) => void = () => assert.fail("No player lookup input mounted");
  let exited = 0;
  let visible = true;
  let players = entries;

  const localization = { ...messages, readNativeSteamLocale: () => locale,
    nativeSteamText: (key: messages.NativeSteamMessage) => messages.nativeSteamText(key, {}, locale) };
  const page = loadLocalComponent("src/platform/decky/ac-cloud-page.tsx", {
    react: { useLayoutEffect: () => {}, useRef },
    "./native-localization": localization,
    "./decky-scroll-viewport": { TopAlignedScrollViewport: ({ children }: any) => children },
    "./decky-responsive-surface": { useDeckyResponsiveSurface: () => undefined },
    "./decky-steam-gamepad-focus": {}, "./decky-compact-cancel-bridge": {}, "./decky-focus-scroll": {},
  });
  function state<T>(initial: T): [T, (next: T | ((previous: T) => T)) => void] {
    const index = cursor++;
    if (!(index in slots)) slots[index] = initial;
    return [slots[index] as T, next => {
      slots[index] = typeof next === "function" ? (next as (previous: T) => T)(slots[index] as T) : next;
    }];
  }
  function memo<T>(value: T, dependencies: unknown[]): T {
    const index = cursor++;
    const old = slots[index] as { value: T; dependencies: unknown[] } | undefined;
    if (old && dependencies.every((dependency, i) => Object.is(dependency, old.dependencies[i]))) return old.value;
    slots[index] = { value, dependencies };
    return value;
  }
  async function apply(command: PlayerCommand): Promise<PlayerResult> {
    calls.push(command);
    const find = (id: string) => players.find(item => item.id === id) ?? player;
    const save = (next: CloudPlayer) => { players = [...players.filter(item => item.id !== next.id), next]; };
    switch (command.action) {
      case "read": return { players };
      case "find": {
        if (lookup) return lookup(command.query);
        const found = find(player.id);
        const query = command.query.toLowerCase();
        return (query === "otherplayer" || query === player.id.toLowerCase()) && found.relation !== "blocked"
          ? { player: found } : { reason: "unavailable" };
      }
      case "favorite": save({ ...find(command.id), relation: "favorite" }); break;
      case "remove": save({ ...find(command.id), relation: "none" }); break;
      case "mute": save({ ...find(command.id), muted: true }); break;
      case "unmute": save({ ...find(command.id), muted: false }); break;
      case "block": save({ id: command.id, name: null, relation: "blocked", muted: false }); break;
      case "unblock": players = players.filter(item => item.id !== command.id); break;
    }
    return { updated: true };
  }

  const opened:string[] = [];
  const { exports } = loadLocalComponent("src/platform/decky/ac-cloud-players-view.tsx", {
    // Simulate selecting the pop-out's settings action for the relationship and safety tests.
    "./ac-player-dialog": {openPlayer: (_viewer:string, target:{id:string;manage:()=>void})=>{
      opened.push(target.id);
      target.manage();
    }},
    react: {
      useState: state, useRef: (initial: unknown) => state({ current: initial })[0],
      useCallback: memo,
      useEffect(effect: () => void, dependencies: unknown[]) {
        if (memo(effect, dependencies) === effect) effects.push(effect);
      },
    },
    "@decky/api": { useQuickAccessVisible: () => visible },
    "./ac-cloud-page": page.exports,
    "./ac-cloud-players": { requestPlayers: (_viewer: string, command: PlayerCommand) => apply(command) },
    "./ac-cloud-profile": { validAcName: (value: string) => /^[A-Za-z0-9_]{2,20}$/.test(value) && /[A-Za-z]/.test(value) },
    "./native-localization": localization,
    "./ac-profile-stats": { usePublicPlayerStats: (_viewer: string, value?: CloudPlayer) =>
      value?.relation !== "blocked" && !value?.muted ? value?.stats : undefined },
    "./ac-player-stats-strip": loadLocalComponent("src/platform/decky/ac-player-stats-strip.tsx", { "./native-localization": localization }).exports,
    "./decky-text-field": { DeckyTextField: ({ label, value, onChange }: any) => {
      input = value => onChange({ currentTarget: { value } });
      return createElement("input", { value, placeholder: label, readOnly: true });
    } },
  });
  const render = () => {
    cursor = 0;
    page.controls.length = 0;
    const html = renderToStaticMarkup(createElement(exports.AcCloudPlayersView, {
      viewer: "viewer", theme: "ac-steam-decky", profile: { id: ownId, name, revision: 1, prompted: true },
      onBack: () => { exited++; },
    }));
    for (const effect of effects.splice(0)) effect();
    return html;
  };
  const button = (action: string) => page.controls.find(control => control["data-ac-cloud-action"] === action);
  const settle = async () => { await new Promise<void>(resolve => setImmediate(resolve)); return render(); };
  return {
    render, button, calls, opened, settle, exited: () => exited,
    setVisible: (next: boolean) => { visible = next; return render(); },
    back: () => { page.controls[0].onCancel(); return render(); },
    edit: (value: string) => { input(value); return render(); },
    activate: async (action: string) => { assert.ok(button(action), action); button(action).onActivate(); return settle(); },
  };
}
