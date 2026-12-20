interface LocalCapture {
  readonly nAppID?: number;
  readonly strGameID?: string;
}
interface LocalIndex {
  readonly screenshots?: Record<string, { readonly local?: LocalCapture }>;
}

// Some clients store shortcut captures with only 30 app bits, packing the
// upper six above the two game-type bits. Require both IDs from Steam.
export function shortcutMediaId(appId: number, index: LocalIndex | undefined,
  hasApp: (id: number) => boolean): string | undefined {
  if (!Number.isInteger(appId) || appId < 0x80000000 || appId > 0xffffffff || !index?.screenshots) return;
  const localId = appId & 0x3fffffff;
  const packed = ((localId & 0xffffff) | ((localId & 0x3f000000) << 2)) >>> 0;
  if (!packed || hasApp(localId) || hasApp(localId + 0x40000000)
    || hasApp((appId ^ 0x40000000) >>> 0) || (packed !== appId && hasApp(packed))) return;
  const id = String(packed);
  let found = false;
  for (const { local } of Object.values(index.screenshots)) {
    if (local?.strGameID !== id) continue;
    if (local.nAppID !== localId) return;
    found = true;
  }
  return found ? id : undefined;
}
