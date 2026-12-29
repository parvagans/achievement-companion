import test from "node:test";
import assert from "node:assert/strict";
import { components } from "./helpers/decky-component-declarations";
import { createElement, Fragment } from "react";
import { loadLocalComponent } from "./helpers/render-decky-component";

function batch() {
  const submitted: string[] = [];
  const { inspectRom, importRom, runRomBatch } = loadLocalComponent("src/platform/decky/ac-add-game-batch-plan.ts", {
    "./native-localization": { nativeSteamText: (key: string) => key },
    "./ac-add-game-shortcuts": {
      prepareRom: async (path: string, viewer: string, hash: boolean) => {
        assert.equal(viewer, "viewer");
        if (path.endsWith("invalid")) throw new Error("Unreadable");
        if (path.endsWith("existing")) return { status: "duplicate", appId: 123 };
        if (path.endsWith("changed") && !hash) return { status: "unsupported" };
        return { status: "ready", name: path, system: "nes", path, cores: [{ id: "core" }] };
      },
      checkRomMatch: async () => ({ check: { match: "unmatched" } }),
      createRomShortcut: async (_viewer: string, preview: { title: string }) => {
        submitted.push(preview.title);
        return preview.title.endsWith("conflict") ? { status: "separate", title: "Alt" } : { status: "created", id: 1234 };
      },
    },
  }).exports;
  return { inspectRom, importRom, runRomBatch, submitted };
}

test("bulk review never creates shortcuts and one failure does not block the rest", async () => {
  const { inspectRom, importRom, runRomBatch, submitted } = batch();
  const active = () => true;
  const files = ["existing", "invalid", "changed", "conflict", "working"].map(file => ({ file }));
  const review = await runRomBatch(files, ({ file }: { file: string }) => inspectRom(file, "/roms/", "viewer"), active, () => {});
  assert.deepEqual(submitted, []);
  const rows = await runRomBatch(review, (row: unknown) => importRom(row, "viewer", active), active, () => {});
  assert.deepEqual(submitted, ["/roms/conflict", "/roms/working"]);
  assert.deepEqual(Array.from(rows, (row: any) => row.reason ?? row.state),
    ["acAddGameDuplicate", "acAddGameFailed", "acAddGameChanged", "acBatchConflict", "added"]);
});

test("stopping an import finishes only the current shortcut", async () => {
  const { runRomBatch } = batch();
  let active = true;
  const results = await runRomBatch([{ file: "a" }, { file: "b" }], async ({ file }: { file: string }) => {
    active = false;
    return { file, state: "added" };
  }, () => active, () => {});
  assert.equal(results.length, 1);
  assert.equal(results[0].file, "a");
});

test("editing a batch preserves each selected system and core across another inspection", async () => {
  const { reviewRom } = loadLocalComponent("src/platform/decky/ac-add-game-batch-plan.ts", {
    "./native-localization": { nativeSteamText: (key: string) => key },
    "./ac-add-game-shortcuts": {
      prepareRom: async (path: string, viewer: string, hash: boolean, system?: string) => {
        if (!system) return { status: "choose-system", systems: [] };
        assert.equal(system, "genesis");
        return { status: "ready", system, path, name: "Rechecked", systemName: "Genesis",
          cores: path.endsWith("missing") ? [{ id: "first" }] : [{ id: "first" }, { id: "chosen" }] };
      },
      checkRomMatch: async () => ({ check: { match: "unmatched" } }),
    },
  }).exports;
  const previous = { file: "disc", state: "ready", coreId: "chosen", preview: { prepared: { system: "genesis" } } };
  const reviewed = await reviewRom("disc", "/roms", "viewer", previous);
  assert.equal(reviewed.coreId, "chosen");
  assert.equal(reviewed.preview.title, "Rechecked");
  assert.equal((await reviewRom("missing", "/roms", "viewer", { ...previous, file: "missing" })).state, "skipped");
  assert.equal((await reviewRom("new", "/roms", "viewer", previous)).state, "choose");
});

test("after a failed collection assignment clearing the option keeps the picker and permits another choice", async () => {
  let slot = 0;
  const choice = { option: "id:removed", name: "" };
  const state = [new Set(), "", 0, undefined, "done", [{ state: "added", file: "a", id: 33 }], choice, "", true];
  const { AcAddGameBatch } = await components("ac-add-game-batch.tsx",
    ["AcAddGameBatch", "ReviewRow", "pair", "stack"], {
      createElement, Fragment, DialogButton: "button", Focusable: "region", AcCollectionFields: "picker",
      acCollectionIssue: () => undefined, t: (key: string) => key,
      useState: (initial: unknown) => [slot < state.length ? state[slot++] : initial, () => {}],
      useEffect() {}, useRef: (current: unknown) => ({ current }),
    });
  const render = () => {
    slot = 0;
    const tree = AcAddGameBatch({ listing: { folder: "/roms", files: ["a"], folders: [], parent: "/" }, viewer: "a", onBack() {} });
    function find(node: any, type: string): any {
      if (!node?.props) return;
      if (node.type === type && (type !== "button" || node.props.children === "acCollectionAdd")) return node;
      for (const child of [node.props.children].flat()) {
        const match = find(child, type);
        if (match) return match;
      }
    }
    assert.ok(find(tree, "picker"));
    return find(tree, "button").props;
  };
  assert.equal(render().disabled, false);
  choice.option = "";
  assert.equal(render().disabled, true);
  choice.option = "id:replacement";
  assert.equal(render().disabled, false);
});
