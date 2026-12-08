import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { PageMeta } from "~/features/links/server/parse-html";
import type { Provider } from "~/features/links/server/schema";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import {
  instagramFacts,
  normalizeUrl,
  PROVIDER_NAMES,
  providerOf,
  tiktokAuthor,
  youtubeId,
} from "~/features/links/providers";
import {
  cleanText,
  parseHtml,
  subredditOf,
  tweetText,
} from "~/features/links/server/parse-html";
import {
  checkUrl,
  isRefused,
  safeGet,
  safeGetJson,
} from "~/features/links/server/safe-fetch";
import { link } from "~/features/links/server/schema";
import { linkImagePath } from "~/features/media/server/storage";

// A card is fetched again when someone shares the link a day later.
const FRESH_MS = 24 * 60 * 60 * 1000;
const IMAGE_WIDTH = 1200;

type OEmbed = {
  title?: string;
  author_name?: string;
  provider_name?: string;
  thumbnail_url?: string;
  html?: string;
};

type Card = Omit<PageMeta, "image"> & { images: string[] };

const oembed = (endpoint: string, url: string) =>
  safeGetJson<OEmbed>(`${endpoint}${encodeURIComponent(url)}`);

async function readPage(url: string): Promise<PageMeta | null> {
  try {
    const page = await safeGet(url);
    if (page.status >= 400 || !/html|xml/i.test(page.contentType)) return null;
    return parseHtml(page.body.toString("utf8"), page.url);
  } catch {
    return null;
  }
}

function empty(): Card {
  return {
    title: null,
    description: null,
    siteName: null,
    author: null,
    images: [],
    isVideo: false,
  };
}

// Each site answers servers in its own way. oEmbed where the site has it, the page's tags elsewhere.
async function readCard(provider: Provider, url: URL): Promise<Card> {
  const href = url.toString();
  if (provider === "youtube") {
    const data = await oembed(
      "https://www.youtube.com/oembed?format=json&url=",
      href,
    );
    const id = youtubeId(url);
    return {
      ...empty(),
      title: cleanText(data?.title, 200),
      author: cleanText(data?.author_name, 80),
      isVideo: true,
      // The large frame has no black bars. Not every video has one, so the oEmbed picture comes next.
      images: [
        ...(id ? [`https://i.ytimg.com/vi/${id}/maxresdefault.jpg`] : []),
        ...(data?.thumbnail_url ? [data.thumbnail_url] : []),
      ],
    };
  }
  if (provider === "tiktok") {
    const data = await oembed("https://www.tiktok.com/oembed?url=", href);
    return {
      ...empty(),
      title: cleanText(data?.title, 200) ?? "TikTok video",
      author: data?.author_name
        ? `@${data.author_name.replace(/^@/, "")}`
        : tiktokAuthor(url),
      isVideo: true,
      images: data?.thumbnail_url ? [data.thumbnail_url] : [],
    };
  }
  if (provider === "x") {
    const data = await oembed(
      "https://publish.twitter.com/oembed?omit_script=1&dnt=true&url=",
      href,
    );
    return {
      ...empty(),
      description: data?.html ? tweetText(data.html) : null,
      author: cleanText(data?.author_name, 80),
    };
  }
  if (provider === "reddit") {
    const data = await oembed("https://www.reddit.com/oembed?url=", href);
    return {
      ...empty(),
      title: cleanText(data?.title, 200),
      author: data?.author_name ? `u/${data.author_name}` : null,
      siteName: data?.html ? subredditOf(data.html) : null,
    };
  }
  if (provider === "instagram") {
    const facts = instagramFacts(url);
    return {
      ...empty(),
      title: facts.title,
      author: facts.author,
      isVideo: facts.isVideo,
    };
  }
  const page = await readPage(href);
  if (!page) return empty();
  const { image, ...rest } = page;
  return { ...rest, images: image ? [image] : [] };
}

// Copies the first picture that loads into MEDIA_DIR as WebP. Returns its size, or null.
async function storeImage(linkId: string, candidates: string[]) {
  for (const candidate of candidates) {
    try {
      const file = await safeGet(candidate, {
        accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8",
        maxBytes: 12 * 1024 * 1024,
        timeoutMs: 8000,
      });
      if (file.status !== 200 || !file.contentType.startsWith("image/"))
        continue;
      const path = linkImagePath(linkId);
      await mkdir(dirname(path), { recursive: true });
      const { data, info } = await sharp(file.body, { failOn: "none" })
        .rotate()
        .resize({ width: IMAGE_WIDTH, withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer({ resolveWithObject: true });
      // A tiny picture is a tracking pixel or an icon, not a preview.
      if (info.width < 120 || info.height < 60) continue;
      await writeFile(path, data);
      return { width: info.width, height: info.height };
    } catch {
      // The next picture may load.
    }
  }
  await rm(linkImagePath(linkId), { force: true });
  return null;
}

export type LinkCard = typeof link.$inferSelect & { hasImage: boolean };

function asCard(row: typeof link.$inferSelect): LinkCard {
  return { ...row, hasImage: row.imageWidth !== null };
}

// The card of a link: from the table while fresh, else fetched again.
export async function linkPreview(db: DbOrTx, raw: string): Promise<LinkCard> {
  const normalized = normalizeUrl(raw);
  if (!normalized)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "That is not a link.",
    });
  try {
    checkUrl(normalized);
  } catch (error) {
    if (isRefused(error))
      throw new TRPCError({ code: "BAD_REQUEST", message: error.message });
    throw error;
  }
  const [known] = await db.select().from(link).where(eq(link.url, normalized));
  if (known && Date.now() - known.fetchedAt.getTime() < FRESH_MS)
    return asCard(known);

  const url = new URL(normalized);
  const provider = providerOf(url);
  const card = await readCard(provider, url).catch(() => empty());
  const [row] = known
    ? [known]
    : await db
        .insert(link)
        .values({ url: normalized, provider })
        .onConflictDoUpdate({ target: link.url, set: { provider } })
        .returning();
  const image = await storeImage(row!.id, card.images);
  const [saved] = await db
    .update(link)
    .set({
      provider,
      title: card.title,
      description: card.description,
      siteName:
        card.siteName ??
        (provider === "web"
          ? url.hostname.replace(/^www\./, "")
          : PROVIDER_NAMES[provider]),
      author: card.author,
      isVideo: card.isVideo,
      imageWidth: image?.width ?? null,
      imageHeight: image?.height ?? null,
      fetchedAt: new Date(),
    })
    .where(eq(link.id, row!.id))
    .returning();
  return asCard(saved!);
}
