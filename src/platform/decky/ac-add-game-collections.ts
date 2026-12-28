interface Shortcut {
  appid: number;
  BIsShortcut(): boolean;
}

interface Collection {
  id: string;
  displayName: string;
  bIsEditable: boolean;
  bAllowsDragAndDrop: boolean;
  apps: ReadonlySet<number>;
  AddApps(apps: Shortcut[]): void;
  Save(): Promise<void>;
}

interface CollectionStore {
  userCollections: Collection[];
  GetCollection(id: string): Collection | undefined;
  GetUserCollectionsByName(name: string): Collection[];
  BIsSystemCollectionName(name: string): boolean;
  BIsPartnerCollectionName?(name: string): boolean;
  NewUnsavedCollection(name: string, filter: undefined, apps: Shortcut[]): Collection;
}

interface SteamLibrary {
  collectionStore?: CollectionStore;
  appStore?: { GetAppOverviewByAppID(id: number): Shortcut | undefined };
}

export const acConsoleNames = {
  gba: "Game Boy Advance",
  nes: "Nintendo Entertainment System",
  snes: "Super Nintendo Entertainment System",
};

export type AcCollectionChoice = { option: string; name: string };
export const acNewCollection = "create";

function store() {
  return (globalThis as SteamLibrary).collectionStore;
}

function writable(c: Collection) {
  return c.bIsEditable && c.bAllowsDragAndDrop && typeof c.AddApps === "function";
}

export function acCollectionOptions() {
  const library = store();
  if (!library || !Array.isArray(library.userCollections)) return [];
  return library.userCollections.filter(writable).map(c => ({ data: "id:" + c.id, label: c.displayName }));
}

export function acCollectionIssue({ option, name }: AcCollectionChoice) {
  if (!option) return;
  const library = store();
  if (!library) return "acCollectionUnavailable";
  if (option !== acNewCollection) {
    const current = option.startsWith("id:") && library.GetCollection?.(option.slice(3));
    return current && writable(current) ? undefined : "acCollectionUnavailable";
  }
  const title = name.trim();
  if (!title) return "acCollectionEmpty";
  if (!library.NewUnsavedCollection || !library.GetUserCollectionsByName || !library.BIsSystemCollectionName)
    return "acCollectionUnavailable";
  // Steam's SaveCollection can replace a same-name collection. Check with
  // Steam's own comparison rules immediately before creating anything.
  if (library.BIsSystemCollectionName(title) || library.BIsPartnerCollectionName?.(title)
      || library.GetUserCollectionsByName(title).length) return "acCollectionTaken";
  return;
}

export async function acAssignCollection(appId: number | readonly number[], choice: AcCollectionChoice): Promise<string> {
  const library = store();
  const apps: Shortcut[] = [];
  for (const id of new Set(typeof appId === "number" ? [appId] : appId)) {
    const app = (globalThis as SteamLibrary).appStore?.GetAppOverviewByAppID(id);
    if (!app?.BIsShortcut?.() || app.appid !== id) throw new Error("Shortcut unavailable");
    apps.push(app);
  }
  if (!library || !apps.length || !choice.option || acCollectionIssue(choice)) {
    throw new Error("Collection unavailable");
  }
  let collection: Collection;
  if (choice.option === acNewCollection) {
    collection = library.NewUnsavedCollection(choice.name.trim(), undefined, apps);
    await collection.Save();
  } else {
    const selected = library.GetCollection(choice.option.slice(3));
    if (!selected || !writable(selected)) throw new Error("Collection is no longer available");
    collection = selected;
    // AddApps performs its own save. Never resave or rebuild an existing list.
    const missing = apps.filter(app => !selected.apps.has(app.appid));
    if (missing.length) await collection.AddApps(missing);
  }
  for (let attempt = 0; attempt < 20 && library === store(); attempt++) {
    const current = library.GetCollection(collection.id);
    if (current && apps.every(app => current.apps.has(app.appid))) return current.displayName;
    await new Promise(resolve => setTimeout(resolve, 75));
  }
  throw new Error("Steam did not confirm collection membership");
}
