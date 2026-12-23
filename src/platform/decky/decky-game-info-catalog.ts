import { GAME_INFO_CATALOG } from "./decky-game-info-catalog-data";

export interface GameFacts {
  readonly editionKey?: string | undefined;
  readonly igdbUrl?: string | undefined;
  readonly engine?: string | undefined;
  readonly description?: string | undefined;
  readonly story?: string | undefined;
  readonly gameplay?: string | undefined;
  readonly edition?: string | undefined;
  readonly metascore?: { readonly score: number; readonly url: string } | undefined;
  readonly releaseDate?: string | undefined;
  readonly developer?: string | undefined;
  readonly publisher?: string | undefined;
  readonly genre?: string | undefined;
  readonly players?: string | undefined;
  readonly modes?: string | undefined;
  readonly series?: string | undefined;
  readonly sourceUrl?: string | undefined;
  readonly wikidataId?: string | undefined;
  readonly englishArticle?: string | undefined;
}

interface CatalogEntry extends GameFacts {
  readonly platform: string | readonly string[];
  readonly titles: readonly string[];
}

// Original summaries and edition-specific facts. Catalog matches always require a known platform.
export const catalog: readonly CatalogEntry[] = [
  { platform: "Fairchild Channel F", titles: ["Videocart-03: Video Blackjack", "Video Blackjack"],
    sourceUrl: "https://retroachievements.org/game/9084", genre: "Card game",
    description: "Bet your credits against the dealer in this Fairchild Channel F version of blackjack.",
    gameplay: "Try to beat the dealer without going over 21. A hand of three or more cards can still reach 21, but only your first two cards can make a natural blackjack." },
  { platform: "Mega Duck", titles: ["The Brick Wall"], genre: "Arcade", developer: "Timlex", publisher: "Creatronic",
    sourceUrl: "https://retroachievements.org/game/10797",
    description: "Your tiny tank stands between a much larger enemy tank and a crumbling brick wall.",
    gameplay: "Fire bricks into the gaps left by enemy shells. Keep the wall intact until time runs out to clear the stage." },
  { platform: "Watara Supervision", titles: ["Crystball"], genre: "Brick breaker",
    sourceUrl: "https://retroachievements.org/game/17613",
    description: "Crystball turns the Supervision screen into a wall of bricks. A single paddle is all that keeps the ball in play.",
    gameplay: "Slide beneath the falling ball to send it back into the wall. Clear the last brick to move to the next layout." },
  { platform: "Pokemon Mini", titles: ["Pokémon Pinball mini", "Pokemon Pinball mini"], genre: "Pinball",
    sourceUrl: "https://retroachievements.org/game/14715",
    description: "Diglett is your first partner in this pocket-sized pinball game with 90 stages.",
    gameplay: "Aim a Poké Ball into each hole. Quest mode has 70 stages, with ten more each in Time Attack and Score Attack." },
  { platform: ["Arduboy", "WASM-4", "Uzebox"], titles: ["2048"], genre: "Puzzle",
    description: "Slide numbered tiles across a four-by-four board. Two matching tiles merge into one worth twice as much. The goal is to create a 2048 tile.",
    gameplay: "Each move shifts the whole board. Keep your largest tile in a corner and leave room to bring smaller pairs together." },
  { platform: "Interton VC 4000", titles: ["Blackjack"], genre: "Card game", releaseDate: "1978",
    sourceUrl: "https://retroachievements.org/game/21622",
    description: "Play against the dealer and get as close to 21 as possible without going over.",
    gameplay: "Take another card or stand on your total. An ace paired with a ten or a face card wins you a natural blackjack." },
  { platform: "Elektor TV Games Computer", titles: ["Attack from Space"], genre: "Shoot ’em up", releaseDate: "1982",
    sourceUrl: "https://retroachievements.org/game/24641",
    description: "An arcade shooter built around four successive waves of attackers.",
    gameplay: "Clear all four waves to finish a loop. The attack then starts again, challenging you to survive another cycle." },
  // https://retroachievements.org/game/754
  { platform: "Game Boy Advance", wikidataId: "Q3024823", titles: ["Dragon Ball Z: Buu's Fury", "Buu's Fury"], releaseDate: "2004-09-14",
    series: "The Legacy of Goku", sourceUrl: "https://retroachievements.org/game/754", developer: "Webfoot Technologies", publisher: "Atari", genre: "Action RPG", players: "1",
    description: "The third Legacy of Goku game adapts the final arc of Dragon Ball Z as a top-down action RPG.",
    story: "Seven years after the Cell Games, a tournament reunites Goku with his friends. The wizard Babidi steals energy from Earth’s strongest fighters to awaken Majin Buu. The fight takes the Z Fighters from the World Tournament to the Supreme Kai’s world.",
    gameplay: "Switch between Goku, Gohan, Vegeta, Goten, and Trunks as the story progresses. Assign stat points when you level up, equip weighted gear, and use transformations and fusion in real-time combat." },
  // https://blog.playstation.com/2015/10/09/uncharted-the-nathan-drake-collection-now-available-on-ps4/
  { platform: "PlayStation 4", titles: ["Uncharted: The Nathan Drake Collection", "The Nathan Drake Collection"], releaseDate: "2015-10-09",
    series: "Uncharted", sourceUrl: "https://store.playstation.com/en-us/concept/205353/", developer: "Bluepoint Games", publisher: "Sony Interactive Entertainment", genre: "Action-adventure", players: "1",
    description: "Bluepoint’s PS4 collection remasters Drake’s Fortune, Among Thieves, and Drake’s Deception with separate trophy sets.",
    story: "The three campaigns follow Nathan Drake from the search for El Dorado to the hunt for Shambhala and the lost city of Ubar. Elena Fisher and Victor Sullivan are recurring allies.",
    gameplay: "Climb ruins, read Drake’s notebook to solve puzzles, and move between cover during gunfights. The collection includes the three single-player campaigns." },
  // https://gamefaqs.gamespot.com/ps3/632815-god-of-war-hd/data
  { platform: "PlayStation 3", titles: ["God of War HD"], releaseDate: "2010",
    developer: "Bluepoint Games", publisher: "Sony Computer Entertainment", genre: "Action-adventure", series: "God of War", players: "1",
    sourceUrl: "https://gamefaqs.gamespot.com/ps3/632815-god-of-war-hd/data",
    description: "The first God of War casts you as a Spartan warrior taking on the gods of Greek myth.",
    story: "Kratos once pledged himself to Ares and has lived with the consequences ever since. When Ares lays siege to Athens, Athena sends Kratos to find Pandora’s Box, the one weapon that can give a mortal the power to kill a god.",
    gameplay: "Fight crowds with the chained Blades of Chaos, use magic granted by the Olympians, and solve environmental puzzles in Pandora’s Temple. Gorgon Eyes and Phoenix Feathers extend your health and magic.",
    edition: "Bluepoint’s PS3 remaster upgrades the 2005 PlayStation 2 game to 720p and 60 fps, with its own trophy set." },
  // https://www.playstation.com/en-us/the-last-of-us/
  { platform: "PlayStation 3", titles: ["The Last of Us"], releaseDate: "2013",
    developer: "Naughty Dog", publisher: "Sony Computer Entertainment", genre: "Action-adventure",
    description: "Naughty Dog’s original PS3 survival adventure follows Joel and Ellie across a quarantined United States.",
    story: "Twenty years after a fungal outbreak, a smuggler named Joel agrees to take Ellie out of Boston’s quarantine zone. The journey forces them to depend on each other as they pass through territory controlled by the infected, military authorities, and rival survivors.",
    gameplay: "Listen for nearby enemies, distract them with bottles or bricks, and decide whether to avoid them or spend scarce ammunition. The same supplies can craft a medical kit or a Molotov, so preparing for combat can cost you your next chance to heal." },
  // https://www.playstation.com/en-us/games/bloodborne/
  { platform: "PlayStation 4", titles: ["Bloodborne"], releaseDate: "2015-03-24",
    developer: "FromSoftware", publisher: "Sony Interactive Entertainment", genre: "Action RPG",
    description: "FromSoftware’s action RPG takes place in Yharnam, a city known for its blood healing and now overrun by beasts.",
    story: "An outsider seeking treatment is drawn into the Night of the Hunt. Finding the origin of the scourge takes the hunter through deserted wards and into the institutions that gave Yharnam its reputation.",
    gameplay: "Transform weapons mid-combo, interrupt attacks with well-timed gunshots, and recover recently lost health by striking back quickly. Optional Chalice Dungeons add encounters beneath the city." },
  // https://news.xbox.com/en-us/2008/07/30/arcade-geometry-wars-retro-evolved-2/
  { platform: "Xbox 360", wikidataId: "Q5535519", titles: ["Geometry Wars Evolved²", "Geometry Wars: Retro Evolved 2", "Geometry Wars Evolved 2"], releaseDate: "2008-07-30",
    series: "Geometry Wars", sourceUrl: "https://investor.activision.com/node/17666", developer: "Bizarre Creations", publisher: "Activision", genre: "Twin-stick shooter", players: "1–4",
    description: "Bizarre Creations’ Xbox Live Arcade sequel builds six different score challenges around one ship and a neon grid that fills with enemies. It follows the original Geometry Wars, which began as a garage minigame in Project Gotham Racing 2.",
    gameplay: "Collect Geoms from destroyed enemies to raise your multiplier. Deadline gives you three minutes to score. King lets you fire only inside shrinking safe zones. Pacifism disables your weapons and makes exploding gates your only way to clear enemies. Evolved, Waves, and Sequence round out the six modes.",
    edition: "The Xbox 360 release supports solo leaderboards and local co-op or versus play for up to four players." },
  // https://www.gog.com/en/game/doom_2016
  { platform: "PC", wikidataId: "Q513867", titles: ["DOOM (2016)"], releaseDate: "2016",
    developer: "id Software", publisher: "Bethesda Softworks", genre: "First-person shooter",
    description: "id Software’s 2016 Doom brings the series back to a UAC research facility on Mars.",
    story: "The Doom Slayer awakens after a breach lets demons into the facility. The UAC has been using energy drawn from Hell, and the Slayer sets out to stop the invasion at its source.",
    gameplay: "Keep moving through arena fights. Staggered demons drop health when finished up close, and chainsaw kills refill ammunition. Weapon mods and runes let you change how the arsenal handles." },
  { platform: "PC", titles: ["Batman: Arkham Asylum Game of the Year Edition", "Batman: Arkham Asylum GOTY Edition", "Batman: Arkham Asylum"],
    developer: "Rocksteady Studios", publisher: "Warner Bros. Interactive Entertainment", genre: "Action-adventure",
    series: "Batman: Arkham", players: "1", sourceUrl: "https://www.gog.com/en/game/batman_arkham_asylum_goty",
    description: "A single-player Batman adventure set on Arkham Island.",
    story: "Batman escorts the Joker back to Arkham Asylum, where the transfer turns out to be part of a plan to seize the island. With staff held hostage, Batman has to uncover what the Joker wants from the facility.",
    gameplay: "Use Detective Mode to track evidence, chain counters in Freeflow combat, and pick off armed enemies from vents and gargoyles. Riddler challenges reward exploring the island off the main path." },
  { platform: "PC", titles: ["Batman: Arkham City - Game of the Year Edition", "Batman: Arkham City GOTY"],
    releaseDate: "2012", developer: "Rocksteady Studios", publisher: "Warner Bros. Interactive Entertainment",
    genre: "Action-adventure", series: "Batman: Arkham", players: "1",
    sourceUrl: "https://www.gog.com/en/game/batman_arkham_city_goty",
    description: "Rocksteady’s second Arkham game opens up an entire district of Gotham, walled off as a prison.",
    story: "Hugo Strange has taken control of Arkham City and knows Batman’s identity. After Bruce Wayne is thrown inside, he has to find out what Strange’s Protocol 10 will do while the Joker and rival gangs fight for the streets.",
    gameplay: "Glide across the district, dive into fights with counters and gadgets, and use rooftops to approach armed enemies. Catwoman has her own missions, and the Riddler’s trophies make use of the city’s traversal tools.",
    edition: "The Game of the Year edition bundles the Catwoman missions, Harley Quinn’s Revenge, and the Robin and Nightwing challenge packs." },
  { platform: ["PC", "Xbox One", "Xbox Series X|S"], wikidataId: "Q110206584", titles: ["Call of Duty: Modern Warfare II", "Call of Duty: Modern Warfare II (2022)"],
    releaseDate: "2022-10-28", developer: "Infinity Ward", publisher: "Activision", genre: "First-person shooter",
    series: "Call of Duty: Modern Warfare", modes: "Campaign, multiplayer, co-op",
    sourceUrl: "https://www.callofduty.com/en/blog/2022/10/call-of-duty-modern-warfare-II-campaign-early-access-launch-overview",
    description: "Infinity Ward’s 2022 sequel continues the rebooted Modern Warfare campaign with Price, Ghost, Soap, and Gaz.",
    story: "Three years after Task Force 141 forms, its search for stolen missiles takes it from Al Mazrah to Las Almas, where the team works with Mexican special forces and crosses a cartel.",
    gameplay: "The campaign mixes stealth, close-quarters firefights, and vehicle sequences. Multiplayer includes six-player teams and large Ground War matches. The Gunsmith uses shared weapon platforms to unlock attachments and variants, while Special Ops adds co-op missions." },
  { platform: "Xbox 360", wikidataId: "Q486351", titles: ["Modern Warfare 2", "Call of Duty: Modern Warfare 2", "Call of Duty: Modern Warfare 2 (2009)"],
    releaseDate: "2009-11-10", developer: "Infinity Ward", publisher: "Activision",
    genre: "First-person shooter", series: "Call of Duty: Modern Warfare", modes: "Campaign, multiplayer, co-op",
    sourceUrl: "https://store.steampowered.com/app/10180/",
    description: "The 2009 sequel to Call of Duty 4 follows the original Modern Warfare timeline.",
    story: "The campaign switches between Task Force 141 pursuing Vladimir Makarov and U.S. Army Rangers caught in a widening war. Soap and Captain Price return from the previous game.",
    gameplay: "The campaign moves from a mountain infiltration to urban defense. Spec Ops offers smaller solo or two-player challenges, while competitive multiplayer builds loadouts around perks, attachments, and killstreak rewards." },
  { platform: "Xbox 360", titles: ["Gears of War"], releaseDate: "2006", developer: "Epic Games", publisher: "Microsoft Game Studios",
    genre: "Third-person shooter", series: "Gears of War", sourceUrl: "https://www.xbox.com/en-US/games/store/gears-of-war/BPN08ZDRPSFK",
    description: "Epic’s original Xbox 360 cover shooter follows Delta Squad during the war for the planet Sera.",
    story: "The Locust Horde has risen from underground and driven humanity to the brink. The Coalition releases former soldier Marcus Fenix from prison, sending him and Dominic Santiago to find a way to strike at the Locust tunnels.",
    gameplay: "Move between cover, time active reloads, and flank enemies or cut through them with the Lancer’s chainsaw. A second player can join the campaign as Dom." },
  { platform: "Xbox 360", titles: ["Halo: CE Anniversary", "Halo: Combat Evolved Anniversary"], releaseDate: "2011-11-15",
    developer: "343 Industries, Saber Interactive, Certain Affinity", publisher: "Microsoft Studios", genre: "First-person shooter",
    series: "Halo", sourceUrl: "https://news.xbox.com/en-us/2011/08/26/news-from-halo-fest/",
    description: "The Xbox 360 remaster of Halo’s first campaign.",
    story: "The crew of the Pillar of Autumn flees the Covenant and discovers a ring world. Master Chief and Cortana land on the ring to protect the survivors and discover what the installation was built to do.",
    gameplay: "Drive Warthogs, use Covenant weapons, and fight through the original campaign. You can swap between classic and remastered visuals during play. Terminals add stories about the ring and its monitor." },
  { platform: "PlayStation 3", titles: ["Ratchet & Clank: Into the Nexus", "Ratchet & Clank: Nexus"], releaseDate: "2013",
    developer: "Insomniac Games", publisher: "Sony Computer Entertainment", genre: "Action platformer", series: "Ratchet & Clank",
    players: "1", sourceUrl: "https://blog.playstation.com/2013/11/12/ratchet-clank-into-the-nexus-out-today/",
    description: "Insomniac closes out the PS3 Future saga with a shorter Ratchet & Clank adventure.",
    story: "Ratchet and Clank volunteer to escort prisoner Vendra Prog. When the transfer goes wrong, the pair pursue her into the remote Zarkov Sector and discover her connection to creatures from another dimension.",
    gameplay: "Fight with upgradeable gadgets and guns, build routes with gravity beams, and guide Clank through side-scrolling dimensional puzzles." },
  { platform: "Nintendo 64", wikidataId: "Q60029557", titles: ["StarCraft 64"], releaseDate: "2000", developer: "Mass Media Games, Blizzard Entertainment",
    publisher: "Nintendo", genre: "Real-time strategy", series: "StarCraft", sourceUrl: "https://retroachievements.org/",
    description: "The Nintendo 64 adaptation of StarCraft and its Brood War expansion.",
    story: "In the Koprulu sector, Terran colonies are caught between the Zerg swarm and the Protoss. The campaigns let you follow all three factions as the conflict changes their leadership and alliances.",
    gameplay: "Build bases, gather minerals and gas, and command Terran, Protoss, or Zerg armies using the N64 controller. The cartridge includes missions from both PC campaigns and supports two-player split-screen with the Expansion Pak." },
];

function normalizedTitle(title: string): string {
  return title.replace(/[™®’']/gu, "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function readBundledGameInfo(platform: string | readonly string[] | undefined, ...titles: readonly string[]): GameFacts | undefined {
  if (platform === undefined) return undefined;
  const platforms = typeof platform === "string" ? [platform] : platform;
  if (platforms.length === 0) return undefined;
  const knownTitles = new Set(titles.map(normalizedTitle));
  const entry = catalog.find(candidate => {
    const editions = typeof candidate.platform === "string" ? [candidate.platform] : candidate.platform;
    return platforms.every(system => editions.includes(platformAliases[system] ?? system)) && candidate.titles.some(title => knownTitles.has(normalizedTitle(title)));
  });
  if (entry === undefined) return undefined;
  const { platform: _platform, titles: _titles, ...facts } = entry;
  return { ...facts, editionKey: "edition:" + entry.titles[0] };
}

type CatalogRow = readonly [title: string, id: string, date?: string, developer?: string,
  publisher?: string, genre?: string, series?: string, players?: string];
type ArticleIdentity = readonly [id: string, englishArticle: string];
type Catalog = {
  readonly igdb: Record<string, string>;
  readonly descriptions?: Record<string, readonly [string, string]>;
  readonly engines: Record<string, string>;
  readonly terms: Record<string, readonly string[]>;
  readonly platforms: Readonly<Record<string, readonly CatalogRow[]>>;
  readonly ids: Readonly<Record<"ra" | "steam", Readonly<Record<string, ArticleIdentity>>>>;
};
const platformAliases: Readonly<Record<string, string>> = {
  "Pokémon Mini": "Pokemon Mini", "Nintendo Wii": "Wii", "Nintendo Wii U": "Wii U", "Nintendo Game Boy": "Game Boy",
  GameBoy: "Game Boy", GB: "Game Boy", GBC: "Game Boy Color", "GameBoy Color": "Game Boy Color",
  "Nintendo Game Boy Color": "Game Boy Color", NDS: "Nintendo DS", DS: "Nintendo DS",
  "Sega Dreamcast": "Dreamcast", "Sega Saturn": "Saturn", "Sega Genesis": "Genesis/Mega Drive",
  "Mega Drive": "Genesis/Mega Drive", "Sega Master System": "Master System", PSP: "PlayStation Portable",
  GBA: "Game Boy Advance", "Nintendo Game Boy Advance": "Game Boy Advance", N64: "Nintendo 64",
  "Nintendo GameCube": "GameCube", "SNES/Super Famicom": "Super Nintendo Entertainment System",
  "NES/Famicom": "Nintendo Entertainment System", "PlayStation 1": "PlayStation",
};
let decodedCatalog: Promise<Catalog> | undefined;

function parseCatalog(): Promise<Catalog> {
  return decodedCatalog ??= (async () => {
    // Uint8Array.from(string, callback) iterates millions of boxed characters on Steam CEF.
    const binary = atob(GAME_INFO_CATALOG);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    return await new Response(stream).json() as Catalog;
  })();
}

export async function loadCatalogGameInfo(platforms: readonly string[], titles: readonly string[],
  identity?: { readonly provider: "ra" | "steam"; readonly id: string },
  locale = "en",
): Promise<GameFacts | undefined> {
  const { platforms: catalogPlatforms, ids, igdb, engines, terms, descriptions } = await parseCatalog();
  const translated = (term?: string) => term && (terms[term]?.[["de", "es", "pl", "ru"].indexOf(locale)] || term);
  const exact = identity && Object.hasOwn(ids[identity.provider], identity.id) ? ids[identity.provider][identity.id] : undefined;
  const groups = platforms.map(platform => catalogPlatforms[platformAliases[platform] ?? platform] ?? []);
  const known = exact?.[0] ?? readBundledGameInfo(platforms, ...titles)?.wikidataId;
  let row: CatalogRow | undefined;
  if (known) {
    for (const group of groups) {
      row = group.find(candidate => candidate[1] === known);
      if (row) break;
    }
  } else {
    const names = new Set(titles.map(normalizedTitle).filter(Boolean));
    for (const group of groups) for (const candidate of group) {
      if (!names.has(normalizedTitle(candidate[0]))) continue;
      if (row && candidate[1] !== row[1]) return undefined;
      row ??= candidate;
    }
  }
  const id = known ?? row?.[1];
  if (!id || !/^Q[1-9]\d{0,14}$/u.test(id)) return undefined;
  const slug = igdb[id];
  const text = slug && descriptions?.[slug];
  return { wikidataId: id, englishArticle: exact?.[1],
    igdbUrl: slug ? `https://www.igdb.com/games/${slug}` : undefined,
    description: text?.[0] || undefined, story: text?.[1] || undefined, engine: engines[id],
    releaseDate: platforms.length === 1 ? row?.[2] || undefined : undefined,
    developer: row?.[3] || undefined, publisher: row?.[4] || undefined, genre: translated(row?.[5]) || undefined,
    series: row?.[6] || undefined, modes: translated(row?.[7]) || undefined,
    sourceUrl: `https://www.wikidata.org/wiki/${id}` };
}
