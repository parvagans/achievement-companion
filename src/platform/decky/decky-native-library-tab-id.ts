// Steam uses React-generated prefixes. Both current and legacy clients
// append the same tab name and add _Content for its panel.
export function libraryTabId(id: string, panel = false): string | undefined {
  if (panel !== id.endsWith("_Content")) return undefined;
  const tab = panel ? id.slice(0, -"_Content".length) : id;
  return /[\u00bb:](\w+)$/u.exec(tab)?.[1];
}
