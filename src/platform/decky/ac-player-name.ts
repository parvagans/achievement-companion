// Spaces distinguish display aliases from claimable AC usernames. Only the
// permanent player ID is used for following, blocking, and score ownership.
const traits = [
  "Agile", "Bold", "Brave", "Bright", "Calm", "Clever", "Cool", "Cosmic",
  "Daring", "Epic", "Fierce", "Flying", "Gentle", "Happy", "Hidden", "Keen",
  "Kind", "Lucky", "Merry", "Mighty", "Nimble", "Noble", "Quiet", "Rapid",
  "Retro", "Rising", "Silent", "Speedy", "Swift", "Tiny", "Wild", "Wise",
];
const themes = [
  "Amber", "Aqua", "Arctic", "Ash", "Blue", "Coral", "Dawn", "Dusk",
  "Ember", "Frost", "Gold", "Ivy", "Jade", "Lunar", "Mint", "Moss",
  "Neon", "Night", "Nova", "Onyx", "Opal", "Pearl", "Pixel", "Ruby",
  "Sky", "Snow", "Solar", "Star", "Storm", "Sun", "Wave", "Zen",
];
const mascots = [
  "Badger", "Bear", "Bee", "Bison", "Cat", "Cobra", "Comet", "Crab",
  "Crane", "Crow", "Cub", "Deer", "Dragon", "Drake", "Duck", "Eagle",
  "Elk", "Falcon", "Finch", "Fox", "Frog", "Gecko", "Goat", "Hare",
  "Hawk", "Heron", "Koala", "Koi", "Lion", "Lynx", "Manta", "Mole",
  "Moose", "Moth", "Mouse", "Newt", "Otter", "Owl", "Panda", "Parrot",
  "Puma", "Quail", "Raven", "Robin", "Seal", "Shark", "Sloth", "Snake",
  "Squid", "Stag", "Swan", "Tiger", "Toad", "Turtle", "Viper", "Whale",
  "Wolf", "Wombat", "Wren", "Yak", "Zebra", "Asp", "Orca", "Puffin",
];

export function acDisplayName(player: { id?: string | undefined; name: string | null }): string {
  const { id, name } = player;
  const code = id || name || "";
  // Rankings send a shortened ID, events the full ID, and player lists null.
  if (name && name !== id && !/^AC-[A-F0-9]{6}$/i.test(name)) return name;
  if (!/^AC-(?:[A-F0-9]{20}|[A-F0-9]{6})$/i.test(code)) return name ?? code;

  // Mix the entire public ID so the name is stable on every device and locale.
  let seed = 2166136261;
  for (const char of code.toUpperCase()) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  const pick = (words: string[]) => {
    const word = words[(seed >>> 0) % words.length];
    seed = Math.floor((seed >>> 0) / words.length);
    return word;
  };
  return [pick(traits), pick(themes), pick(mascots)].join(" ");
}
