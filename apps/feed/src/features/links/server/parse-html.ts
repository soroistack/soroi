// Reads the preview tags of a page: Open Graph, Twitter cards, then <title> and the plain description.
// A regex is enough: only the <head> matters and a wrong guess costs a plainer card.

const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "-",
  mdash: "-",
  hellip: "...",
  laquo: "«",
  raquo: "»",
  rsquo: "'",
  lsquo: "'",
  rdquo: '"',
  ldquo: '"',
};

export function decodeEntities(text: string) {
  return text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, code: string) => {
    if (code[0] === "#") {
      const value =
        code[1] === "x" || code[1] === "X"
          ? Number.parseInt(code.slice(2), 16)
          : Number.parseInt(code.slice(1), 10);
      return Number.isFinite(value) && value > 0 && value < 0x110000
        ? String.fromCodePoint(value)
        : whole;
    }
    return NAMED[code.toLowerCase()] ?? whole;
  });
}

export function cleanText(text: string | null | undefined, max: number) {
  if (!text) return null;
  const value = decodeEntities(text).replace(/\s+/g, " ").trim();
  if (!value) return null;
  return value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;
}

function attributes(tag: string) {
  const found: Record<string, string> = {};
  for (const match of tag.matchAll(
    /([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g,
  ))
    found[match[1]!.toLowerCase()] = match[3] ?? match[4] ?? match[5] ?? "";
  return found;
}

export type PageMeta = {
  title: string | null;
  description: string | null;
  siteName: string | null;
  author: string | null;
  image: string | null;
  isVideo: boolean;
};

export function parseHtml(html: string, pageUrl: string): PageMeta {
  const head = html.slice(0, 600_000);
  const meta = new Map<string, string>();
  for (const match of head.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = attributes(match[0]);
    const key = (
      attrs.property ??
      attrs.name ??
      attrs.itemprop ??
      ""
    ).toLowerCase();
    if (key && attrs.content !== undefined && !meta.has(key))
      meta.set(key, attrs.content);
  }
  const title = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1];
  const pick = (...keys: string[]) =>
    keys.map((key) => meta.get(key)).find((value) => value?.trim()) ?? null;
  const image = pick(
    "og:image:secure_url",
    "og:image",
    "og:image:url",
    "twitter:image",
    "twitter:image:src",
    "image",
  );
  let imageUrl: string | null = null;
  if (image)
    try {
      imageUrl = new URL(decodeEntities(image.trim()), pageUrl).toString();
    } catch {
      imageUrl = null;
    }
  const type = (meta.get("og:type") ?? "").toLowerCase();
  return {
    title: cleanText(pick("og:title", "twitter:title") ?? title, 200),
    description: cleanText(
      pick("og:description", "twitter:description", "description"),
      400,
    ),
    siteName: cleanText(pick("og:site_name", "application-name"), 80),
    author: cleanText(pick("author", "article:author", "twitter:creator"), 80),
    image: imageUrl,
    isVideo:
      type.startsWith("video") ||
      meta.has("og:video") ||
      meta.has("og:video:url"),
  };
}

// The tweet text inside X's oEmbed blockquote.
export function tweetText(html: string) {
  const match = /<p\b[^>]*>([\s\S]*?)<\/p>/i.exec(html);
  if (!match) return null;
  const text = match[1]!
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<a\b[^>]*>(pic\.twitter\.com\/\w+)<\/a>/gi, "")
    .replace(/<[^>]+>/g, "");
  return cleanText(text, 400);
}

// The subreddit from Reddit's oEmbed: the last link in the blockquote.
export function subredditOf(html: string) {
  const all = [...html.matchAll(/reddit\.com\/(r\/[\w-]+)\/?"/g)];
  return all.at(-1)?.[1] ?? null;
}
