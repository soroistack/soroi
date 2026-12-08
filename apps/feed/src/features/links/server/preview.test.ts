import { stat } from "node:fs/promises";
import { sql } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { linkImagePath } from "~/features/media/server/storage";
import { db, pool } from "~/platform/db";

// The network is stubbed: each test answers the requests the preview makes.
const answers = new Map<string, { type: string; body: Buffer }>();

vi.mock("~/features/links/server/safe-fetch", async (original) => {
  const real =
    await original<typeof import("~/features/links/server/safe-fetch")>();
  const get = async (url: string) => {
    const found = [...answers].find(([prefix]) => url.startsWith(prefix));
    if (!found) throw new Error(`no answer for ${url}`);
    return {
      url,
      status: 200,
      contentType: found[1].type,
      body: found[1].body,
    };
  };
  return {
    ...real,
    safeGet: get,
    safeGetJson: async (url: string) =>
      JSON.parse((await get(url)).body.toString("utf8")) as unknown,
  };
});

const { linkPreview } = await import("~/features/links/server/service");

const json = (value: unknown) => ({
  type: "application/json",
  body: Buffer.from(JSON.stringify(value)),
});
const picture = async (width: number, height: number) => ({
  type: "image/jpeg",
  body: await sharp({
    create: { width, height, channels: 3, background: "#f2a65a" },
  })
    .jpeg()
    .toBuffer(),
});

const made: string[] = [];

beforeEach(() => answers.clear());

afterAll(async () => {
  if (made.length)
    await db.execute(
      sql`delete from feed.link where url in (${sql.join(
        made.map((url) => sql`${url}`),
        sql`, `,
      )})`,
    );
  await pool.end();
});

async function preview(url: string) {
  const card = await linkPreview(db, url);
  made.push(card.url);
  return card;
}

describe("link cards", () => {
  it("makes a YouTube card with the title, channel and picture", async () => {
    const id = `t${Date.now()}`;
    answers.set(
      "https://www.youtube.com/oembed",
      json({
        title: "Never Gonna Give You Up",
        author_name: "Rick Astley",
        thumbnail_url: "https://i.ytimg.com/vi/x/hqdefault.jpg",
      }),
    );
    answers.set(
      `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`,
      await picture(1280, 720),
    );
    const card = await preview(
      `https://www.youtube.com/watch?v=${id}&si=share`,
    );
    expect(card).toMatchObject({
      provider: "youtube",
      title: "Never Gonna Give You Up",
      author: "Rick Astley",
      siteName: "YouTube",
      isVideo: true,
      imageWidth: 1200,
      imageHeight: 675,
    });
    expect(card.url).not.toContain("si=");
    expect((await stat(linkImagePath(card.id))).size).toBeGreaterThan(0);
  });

  it("makes a TikTok card with the account and cover", async () => {
    answers.set(
      "https://www.tiktok.com/oembed",
      json({
        title: "cat vs cucumber",
        author_name: "scout2015",
        thumbnail_url: "https://p16.tiktokcdn.com/cover.jpg",
      }),
    );
    answers.set("https://p16.tiktokcdn.com/", await picture(540, 960));
    const card = await preview(
      `https://www.tiktok.com/@scout2015/video/${Date.now()}`,
    );
    expect(card).toMatchObject({
      provider: "tiktok",
      title: "cat vs cucumber",
      author: "@scout2015",
      hasImage: true,
    });
  });

  it("makes an X card from the post text", async () => {
    answers.set(
      "https://publish.twitter.com/oembed",
      json({
        author_name: "jack",
        html: '<blockquote><p lang="en">just setting up my twttr</p>&mdash; jack</blockquote>',
      }),
    );
    const card = await preview(`https://x.com/jack/status/${Date.now()}`);
    expect(card).toMatchObject({
      provider: "x",
      description: "just setting up my twttr",
      author: "jack",
      hasImage: false,
    });
  });

  it("makes an Instagram card from the link alone", async () => {
    const card = await preview(
      `https://www.instagram.com/reel/C${Date.now()}/?igsh=abc`,
    );
    expect(card).toMatchObject({
      provider: "instagram",
      title: "Instagram reel",
      siteName: "Instagram",
      isVideo: true,
    });
  });

  it("makes an article card from the page tags and reuses it", async () => {
    const url = `https://news.example/story-${Date.now()}`;
    answers.set(url, {
      type: "text/html; charset=utf-8",
      body: Buffer.from(
        '<meta property="og:title" content="Big news"><meta property="og:image" content="https://news.example/tiny.png">',
      ),
    });
    // A 1 px tracking image is no preview.
    answers.set("https://news.example/tiny.png", await picture(1, 1));
    const card = await preview(url);
    expect(card).toMatchObject({
      provider: "web",
      title: "Big news",
      siteName: "news.example",
      hasImage: false,
    });
    answers.clear();
    expect((await preview(url)).id).toBe(card.id);
  });

  it("refuses a link into the server's own network", async () => {
    await expect(
      linkPreview(db, "http://169.254.169.254/latest"),
    ).rejects.toThrow("not public");
  });
});
