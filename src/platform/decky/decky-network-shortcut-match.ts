type NetworkProvider = "psn" | "xbox-network";

interface ShortcutLaunch {
  readonly strShortcutExe?: string;
  readonly strShortcutStartDir?: string;
  readonly strShortcutLaunchOptions?: string;
  readonly tags?: readonly string[];
}

const steamLaunchers: Readonly<Record<string, NetworkProvider>> = {
  "4505440": "psn", // Asobi: Remote Play
  "4534740": "psn", // Asobi Playtest
  "2693120": "xbox-network", // XBPlay
  "5120830": "xbox-network", // XBPlayer
};

const playStationClient = /^(?:(?:io\.github\.streetpea\.)?chiaki(?:-ng|-deck|4deck)?|pxplay|psplay|ps remote play|asobi(?:[ _-]?deck|[ _-]+remote[ _-]+play)?)$/iu;
const xboxClient = /^(?:(?:io\.github\.unknownskl\.)?greenlight|(?:(?:net\.studio08|net\.stvansol)\.)?xbplay|xbplay remote play for xbox|xbplayer|xcloud)$/iu;
const asobiTag = /^asobi(?::? remote play(?: playtest)?)?$/iu;
const steamInstall = /(?:^|[\\/])steamapps[\\/]common[\\/](Asobi(?: Remote Play(?: Playtest)?| Playtest)?|Studio08|XBPlayer)(?:[\\/]|$)/iu;

function commandTokens(text: string | undefined): string[] {
  return (text ?? "").match(/(?:"[^"]*"|'[^']*'|[^\s"'])+/gu)?.map(token =>
    token.replace(/"([^"]*)"|'([^']*)'/gu, (_, double, single) => double ?? single)) ?? [];
}

function executableName(token: string): string {
  return token.split(/[\\/]/u).at(-1)?.replace(
    /(?:[-_](?:v?\d|linux|amd64|x86_64|arm64|aarch64)[\w.-]*)?\.appimage$|\.(?:exe|app|sh)$/iu, "",
  ) ?? "";
}

function steamInstallProvider(path: string | undefined): NetworkProvider | undefined {
  const directory = steamInstall.exec(path ?? "")?.[1];
  return directory === undefined ? undefined : /^asobi/iu.test(directory) ? "psn" : "xbox-network";
}

function isXboxStreamingUrl(token: string): boolean {
  const candidate = token.replace(/^--(?:app|kiosk|url)=/iu, "");
  if (!/^https:\/\//iu.test(candidate)) return false;
  try {
    const url = new URL(candidate);
    if (url.username || url.password || url.port) return false;
    return url.hostname === "play.xbox.com"
      || /^(?:www\.)?xbox\.com$/u.test(url.hostname)
        && /^\/(?:[a-z]{2}-[a-z]{2}\/)?(?:play|remoteplay)(?:\/|$)/iu.test(url.pathname);
  } catch {
    return false;
  }
}

export function matchDeckyNetworkShortcut(
  details: ShortcutLaunch,
  title: string,
): { readonly provider: NetworkProvider; readonly title: string } | undefined {
  const tokens = [...commandTokens(details.strShortcutExe), ...commandTokens(details.strShortcutLaunchOptions)];
  const topLevelCount = tokens.length;
  const shell = tokens.findIndex(token => /^(?:ba|da|z)?sh$/iu.test(executableName(token)));
  if (shell !== -1) {
    const script = tokens.findIndex((token, index) => index > shell && /^-[a-z]*c[a-z]*$/iu.test(token));
    if (script !== -1) tokens.push(...commandTokens(tokens[script + 1]));
  }

  const providers = new Set<NetworkProvider>();
  const steam = tokens.findIndex(token => /^steam$/iu.test(executableName(token)));
  for (const [index, token] of tokens.entries()) {
    const appId = /^steam:\/\/(?:run|launch|rungameid)\/(\d+)(?=$|[/?#])/iu.exec(token)?.[1]
      ?? (steam !== -1 && index > steam && /^--?applaunch(?:=\d+)?$/iu.test(token)
        ? token.split("=")[1] ?? tokens[index + 1] : undefined);
    if (appId !== undefined && Object.hasOwn(steamLaunchers, appId)) providers.add(steamLaunchers[appId]!);
    if (isXboxStreamingUrl(token)) providers.add("xbox-network");
    // Keep URL hosts and paths distinct from executable and Flatpak names.
    if (token.startsWith("-") || token.includes("://") || token.includes("=")) continue;
    // Bare words in arguments can be game names. Only treat them as clients
    // in the executable position, a shell command, or a recognized wrapper.
    const previous = executableName(tokens[index - 1] ?? "");
    const clientToken = index === 0 || index === topLevelCount || /[\\/]/u.test(token)
      || /[.]/u.test(token) || /^(?:env|exec|flatpak|run|wine(?:64)?|gamemoderun|gamescope|proton)$/iu.test(previous);
    if (!clientToken) continue;
    const name = executableName(token);
    if (playStationClient.test(name) || /(?:^|[\\/])PS Remote Play[\\/]RemotePlay\.exe$/iu.test(token)) providers.add("psn");
    if (xboxClient.test(name)) providers.add("xbox-network");
  }
  if (providers.size > 1) return undefined;
  const provider = providers.values().next().value
    ?? steamInstallProvider(details.strShortcutExe) ?? steamInstallProvider(details.strShortcutStartDir)
    ?? (details.tags?.some(tag => asobiTag.test(tag.trim())) ? "psn" : undefined);
  const name = title.trim();
  const prefix = /^(PlayStation|PSN|PS[345]|Xbox)\s*[-:–—]\s*(\S.*)$/iu.exec(name);
  const explicit = prefix === null ? undefined
    : { provider: /^xbox$/iu.test(prefix[1]!) ? "xbox-network" as const : "psn" as const, title: prefix[2]! };
  if (provider === undefined || provider === explicit?.provider) return explicit;
  return { provider, title: name };
}
