import { historyKinds } from "@core/ac-history-model";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { openLedger, viewerRange } from "./ac-history-db";
import { clearHistoryPlayer, queueHistory } from "./ac-history";

type Result = { ok: boolean; offset: number; payload?: string; name?: string };
type Row = { viewer: string; kind?: typeof historyKinds[number]; schema?: number; key?: string;
  id?: string; appId?: number; at?: number; provider?: string; data?: object };
const stores = ["unlocks", "ac_history"];

function valid(row: Row, viewer: string) {
  return row.viewer === viewer && (row.kind !== undefined
    ? historyKinds.includes(row.kind) && row.schema === 1 && typeof row.key === "string" && !!row.data
    : typeof row.id === "string" && typeof row.provider === "string" && Number.isSafeInteger(row.appId)
      && Number.isSafeInteger(row.at));
}

function finish(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? Error("Invalid history"));
  });
}

async function pages(db: IDBDatabase, viewer: string, consume: (text: string) => Promise<void>) {
  let bytes = 0;
  let count = 0;
  for (const name of stores) {
    let lower: IDBValidKey = [viewer];
    for (;;) {
      const rows = await new Promise<Row[]>((resolve, reject) => {
        const request = db.transaction(name).objectStore(name).getAll(IDBKeyRange.bound(lower, [viewer, []], true, true), 128);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      if (!rows.length) break;
      const text = JSON.stringify(rows);
      bytes += new TextEncoder().encode(text).length + 1;
      await consume(text);
      if (name === "unlocks") count += rows.length;
      const last = rows.at(-1)!;
      if (rows.length < 128) break;
      lower = name === "unlocks" ? [viewer, last.provider!, last.appId!, last.id!] : [viewer, last.kind!, last.key!];
    }
  }
  return { bytes, count };
}

type Operation = "size" | "export" | "restore" | "delete";
export function transferHistory(viewer: string, operation: Operation) {
  // Serialize snapshots with the recorder. No IndexedDB transaction spans a backend call.
  return queueHistory(viewer, () => transfer(viewer, operation));
}
async function transfer(viewer: string, operation: Operation) {
  let offset = 0;
  async function file(action: string, payload = "") {
    const response = await callDeckyBackendMethod<Result>("transfer_ac_history", action, viewer, offset, payload);
    if (!response?.ok) throw Error("History file unavailable");
    offset = response.offset ?? offset;
    return response;
  }
  const db = await openLedger();
  const range = viewerRange(viewer);
  const clearStage = async () => {
    const stage = db.transaction("ac_restore", "readwrite");
    stage.objectStore("ac_restore").delete(range);
    await finish(stage);
  };
  try {
    if (operation === "size") return await pages(db, viewer, async () => {});
    if (operation === "export") {
      await file("begin");
      const size = await pages(db, viewer, async text => { await file("append", text); });
      await file("append", JSON.stringify([{ viewer, format: "ac-history-v1", length: offset }]));
      return { ...size, name: (await file("finish")).name };
    }
    await clearStage();
    if (operation === "restore") {
      let page = 0;
      for (;;) {
        const length = offset;
        const { payload } = await file("read");
        if (!payload || offset <= length) throw Error("Incomplete backup");
        const rows = JSON.parse(payload);
        if (!Array.isArray(rows) || !rows.length || rows.length > 128) throw Error("Invalid page");
        if (rows[0]?.format === "ac-history-v1" && rows[0].viewer === viewer && rows[0].length === length) {
          if ((await file("read")).payload) throw Error("Invalid footer");
          break;
        }
        if (!rows.every(row => valid(row, viewer))) throw Error("Wrong history");
        const stage = db.transaction("ac_restore", "readwrite");
        stage.objectStore("ac_restore").add({ viewer, page: page++, rows });
        await finish(stage);
      }
    } else await file("delete");
    const tx = db.transaction([...stores, "ac_restore"], "readwrite");
    for (const name of stores) tx.objectStore(name).delete(range);
    const cursor = tx.objectStore("ac_restore").openCursor(range);
    cursor.onsuccess = () => {
      const item = cursor.result;
      if (!item) return;
      for (const row of item.value.rows as Row[]) tx.objectStore(row.kind ? "ac_history" : "unlocks").add(row);
      item.delete();
      item.continue();
    };
    await finish(tx);
    clearHistoryPlayer(viewer);
    return { bytes: offset, count: 0 };
  } finally {
    try { if (operation === "restore") await clearStage(); } finally { db.close(); }
  }
}
