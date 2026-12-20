import type { NativeSteamLocale } from "./native-localization";

export interface GameReference {
  readonly description?: string | undefined;
  readonly story?: string | undefined;
  readonly gameplay?: string | undefined;
  readonly url: string;
  readonly language: NativeSteamLocale;
}

const headings = {
  en: { setting: /^(setting|premise|background|scenario|story and setting)$/iu, story: /^(plot|story|synopsis)$/iu, gameplay: /^(gameplay|game mechanics|game modes)$/iu },
  de: { setting: /^(szenario|spielwelt|hintergrund)$/iu, story: /^(handlung|geschichte|inhalt)$/iu, gameplay: /^(spielprinzip|spielmechanik|spielweise|gameplay)$/iu },
  es: { setting: /^(ambientación|contexto)$/iu, story: /^(argumento|trama|historia|sinopsis)$/iu, gameplay: /^(jugabilidad|sistema de juego|modo de juego|modos de juego)$/iu },
  pl: { setting: /^(świat gry|realia)$/iu, story: /^(fabuła|historia)$/iu, gameplay: /^(rozgrywka|mechanika)$/iu },
  ru: { setting: /^(сеттинг|мир игры)$/iu, story: /^(сюжет|история)$/iu, gameplay: /^(игровой процесс|геймплей|режимы игры)$/iu },
} satisfies Record<NativeSteamLocale, { setting: RegExp; story: RegExp; gameplay: RegExp }>;

const editions = new Map<string, Promise<GameReference | undefined>>();
const userAgent = "AchievementCompanion (https://github.com/parvagans/achievement-companion)";

function extractParagraph(element: Element, maximum: number, language: string, sentences: number): string | undefined {
  const paragraph = element.cloneNode(true) as Element;
  for (const extra of paragraph.querySelectorAll("sup, style, script, .mw-editsection, .noprint, .IPA, .reference")) extra.remove();
  const text = paragraph.textContent?.replace(/\s+/gu, " ").trim();
  if (text === undefined || text.length < 45) return undefined;
  const excerpt: string[] = [];
  let length = 0;
  for (const part of new Intl.Segmenter(language, { granularity: "sentence" }).segment(text)) {
    const sentence = part.segment.trim();
    if (length + sentence.length > maximum || excerpt.length >= sentences) break;
    excerpt.push(sentence);
    length += sentence.length + 1;
  }
  return excerpt.length > 0 ? excerpt.join(" ") : undefined;
}

export function extractGameReference(document: Document, html: string, language: NativeSteamLocale, url: string): GameReference | undefined {
  const template = document.createElement("template");
  template.innerHTML = html;
  const output = template.content.querySelector(".mw-parser-output");
  if (output === null || output.querySelector("#disambigbox, .disambig") !== null) return undefined;
  const recognized = headings[language];
  const sections: Partial<Record<"description" | "story" | "setting" | "gameplay", string>> = {};
  let current: keyof typeof sections | undefined = "description";
  for (const element of output.children) {
    const heading = element.matches("h2,h3,h4") ? element : element.querySelector(":scope > :is(h2,h3,h4)");
    if (heading) {
      const label = (heading.querySelector(".mw-headline") ?? heading).textContent?.trim() ?? "";
      const kind = (["setting", "story", "gameplay"] as const).find(key => recognized[key].test(label));
      current = kind;
    } else if (current && !sections[current] && element.matches("p")) {
      const opening = current === "story";
      const excerpt = extractParagraph(element, opening ? 305 : 520, language, opening ? 2 : 4);
      if (excerpt) sections[current] = excerpt;
    }
  }
  const story = sections.setting ?? sections.story;
  if (!sections.description && !story && !sections.gameplay) return undefined;
  return { description: sections.description, story, gameplay: sections.gameplay, language, url };
}

async function fetchWiki<T>(origin: string, params: Record<string, string>, signal: AbortSignal): Promise<T | undefined> {
  const query = new URLSearchParams({ ...params, format: "json", formatversion: "2", origin: "*" });
  const response = await fetch(`${origin}/w/api.php?${query}`, {
    credentials: "omit", headers: { "Api-User-Agent": userAgent }, signal,
  });
  if (!response.ok) return undefined;
  return await response.json() as T;
}

export function loadGameReference(document: Document, wikidataId: string, locale: NativeSteamLocale, englishArticle?: string): Promise<GameReference | undefined> {
  if (!/^Q[1-9]\d{0,14}$/u.test(wikidataId)) return Promise.resolve(undefined);
  const key = `${wikidataId}:${locale}`;
  const existing = editions.get(key);
  if (existing) return existing;
  const pending = (async () => {
    const signal = AbortSignal.timeout(7500);
    const site = `${locale}wiki`;
    const sites = locale === "en" ? site : `${site}|enwiki`;
    const wikidata = "https://www.wikidata.org";
    const entity = englishArticle && locale === "en" ? undefined : await fetchWiki<{
      entities?: Record<string, { sitelinks?: Record<string, { title?: string }> }>;
    }>(wikidata, { action: "wbgetentities", ids: wikidataId, props: "sitelinks", sitefilter: sites }, signal);
    const links = entity?.entities?.[wikidataId]?.sitelinks;
    const title = links?.[site]?.title;
    const language = title ? locale : "en";
    const resolvedTitle = title ?? links?.["enwiki"]?.title ?? (englishArticle ? decodeURIComponent(englishArticle) : undefined);
    if (!resolvedTitle || resolvedTitle.length > 256) return undefined;
    const wiki = `https://${language}.wikipedia.org`;
    const page = await fetchWiki<{ parse?: { text?: string; revid?: number; pageid?: number } }>(
      wiki, { action: "parse", page: resolvedTitle, prop: "text|revid", disableeditsection: "1", redirects: "1" }, signal,
    );
    const parsed = page?.parse;
    if (!parsed?.text || !Number.isSafeInteger(parsed.revid)) return undefined;
    return extractGameReference(document, parsed.text, language, `${wiki}/w/index.php?oldid=${parsed.revid}`);
  })().catch(() => undefined);
  if (editions.size >= 24) {
    const oldest = editions.keys().next();
    if (!oldest.done) editions.delete(oldest.value);
  }
  editions.set(key, pending);
  void pending.then(reference => { if (!reference && editions.get(key) === pending) editions.delete(key); });
  return pending;
}
