import assert from "node:assert/strict";
import test from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  readNativeHiddenAchievementDetails, withNativeHiddenAchievementDetails,
} from "../src/platform/decky/decky-native-hidden-achievement-data";
import { nativeSteamText } from "../src/platform/decky/native-localization";
import { components } from "./helpers/decky-component-declarations";

test("the hidden achievement dialog masks details on open and can reveal one or all", async () => {
  const rows = ["first", "second"].map(strID => withNativeHiddenAchievementDetails({
    strID, strName: "Hidden Trophy", strDescription: "", strImage: "", bHidden: true, bAchieved: false,
    rtUnlocked: 0, flCurrentProgress: 0, flMinProgress: 0, flMaxProgress: 1,
  }, { title: `Title ${strID}`, description: `Description ${strID}` }));
  type RevealSet = ReadonlySet<string>;
  let state: RevealSet | undefined;
  const { HiddenAchievements } = await components("decky-native-hidden-achievements.tsx", ["HiddenAchievements"], {
    createElement, t: nativeSteamText, readNativeHiddenAchievementDetails,
    useState(initial: () => RevealSet) {
      state ??= initial();
      return [state, (value: RevealSet | ((previous: RevealSet) => RevealSet)) => {
        state = typeof value === "function" ? value(state!) : value;
      }];
    },
    Focusable: "div", DialogButton: ({ children }: { children: string }) => createElement("button", {}, children),
  });
  const render = () => HiddenAchievements({ rows });
  const markup = () => renderToStaticMarkup(render());
  const toggleAll = () => render().props.children[0].props.onClick();
  const toggleFirst = () => {
    const first = render().props.children[1].props.children[0] as ReactElement<{ children: ReactElement<{ onClick: () => void }>[] }>;
    first.props.children[0]!.props.onClick();
  };

  assert.match(markup(), /Hidden achievement 1/);
  assert.doesNotMatch(markup(), /Title first|Description second/);
  toggleFirst();
  assert.match(markup(), /Title first/);
  assert.doesNotMatch(markup(), /Description second/);
  toggleAll();
  assert.match(markup(), /Description second/);
  toggleAll();
  assert.doesNotMatch(markup(), /Description first|Description second/);
  toggleFirst();
  state = undefined;
  assert.doesNotMatch(markup(), /Description first/);
});
