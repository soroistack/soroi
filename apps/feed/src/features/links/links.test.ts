import { describe, expect, it } from "vitest";
import {
  firstUrl,
  instagramFacts,
  normalizeUrl,
  providerOf,
  youtubeId,
} from "~/features/links/providers";
import {
  parseHtml,
  subredditOf,
  tweetText,
} from "~/features/links/server/parse-html";
import { checkUrl, isPublicAddress } from "~/features/links/server/safe-fetch";

describe("providers", () => {
  it("knows the social sites", () => {
    const of = (url: string) => providerOf(new URL(url));
    expect(of("https://youtu.be/dQw4w9WgXcQ")).toBe("youtube");
    expect(of("https://m.youtube.com/watch?v=x")).toBe("youtube");
    expect(of("https://vm.tiktok.com/ZM123/")).toBe("tiktok");
    expect(of("https://www.instagram.com/reel/abc/")).toBe("instagram");
    expect(of("https://twitter.com/jack/status/20")).toBe("x");
    expect(of("https://old.reddit.com/r/memes/")).toBe("reddit");
    expect(of("https://notyoutube.com/")).toBe("web");
  });

  it("drops tracking parameters and keeps the ones that matter", () => {
    expect(normalizeUrl("https://youtu.be/dQw4w9WgXcQ?si=abc&t=42#x")).toBe(
      "https://youtu.be/dQw4w9WgXcQ?t=42",
    );
    expect(normalizeUrl("https://x.com/jack/status/20?s=20&t=abc")).toBe(
      "https://x.com/jack/status/20",
    );
    expect(normalizeUrl("https://example.com/a?utm_source=x&page=2")).toBe(
      "https://example.com/a?page=2",
    );
    expect(normalizeUrl("javascript:alert(1)")).toBeNull();
  });

  it("finds a link in a caption", () => {
    expect(firstUrl("look at this (https://example.com/a).")).toBe(
      "https://example.com/a",
    );
    expect(firstUrl("no link")).toBeNull();
  });

  it("reads YouTube ids and Instagram paths", () => {
    expect(youtubeId(new URL("https://www.youtube.com/shorts/abcdefg"))).toBe(
      "abcdefg",
    );
    expect(youtubeId(new URL("https://youtu.be/abcdefg?t=1"))).toBe("abcdefg");
    expect(
      instagramFacts(new URL("https://www.instagram.com/reel/C1/")),
    ).toEqual({ title: "Instagram reel", author: null, isVideo: true });
    expect(
      instagramFacts(new URL("https://www.instagram.com/natgeo/")).author,
    ).toBe("@natgeo");
  });
});

describe("page tags", () => {
  it("reads Open Graph first, then the title", () => {
    const meta = parseHtml(
      `<html><head><title>Plain</title>
      <meta content="The &amp; title" property="og:title">
      <meta name="description" content="Short text">
      <meta property="og:image" content="/pic.jpg">
      <meta property="og:site_name" content="News">
      <meta property="og:type" content="video.other"></head></html>`,
      "https://news.example/a/b",
    );
    expect(meta).toEqual({
      title: "The & title",
      description: "Short text",
      siteName: "News",
      author: null,
      image: "https://news.example/pic.jpg",
      isVideo: true,
    });
    expect(
      parseHtml("<title> Only &#8220;this&#8221; </title>", "https://a.b")
        .title,
    ).toBe("Only “this”");
  });

  it("reads the text of a post on X and the subreddit", () => {
    expect(
      tweetText(
        '<blockquote class="twitter-tweet"><p lang="en">just setting up<br>my twttr <a href="x">pic.twitter.com/abc</a></p>&mdash; jack</blockquote>',
      ),
    ).toBe("just setting up my twttr");
    expect(
      subredditOf(
        '<a href="https://www.reddit.com/user/x/">u/x</a> in <a href="https://www.reddit.com/r/memes/">memes</a>',
      ),
    ).toBe("r/memes");
  });
});

describe("the fetch guard", () => {
  it("refuses private and odd addresses", () => {
    for (const address of [
      "127.0.0.1",
      "10.1.2.3",
      "172.20.0.5",
      "192.168.1.1",
      "169.254.169.254",
      "100.64.0.1",
      "::1",
      "fd00::1",
      "::ffff:127.0.0.1",
      "::ffff:7f00:1",
    ])
      expect(isPublicAddress(address), address).toBe(false);
    expect(isPublicAddress("93.184.216.34")).toBe(true);
    expect(isPublicAddress("2606:4700::1111")).toBe(true);
    expect(isPublicAddress("::ffff:93.184.216.34")).toBe(true);
  });

  it("refuses links it will not fetch", () => {
    for (const url of [
      "http://127.0.0.1/",
      "http://[::1]/",
      "http://localhost:3000/",
      "http://intranet/",
      "https://example.com:8443/",
      "file:///etc/passwd",
      "https://user:pass@example.com/",
    ])
      expect(() => checkUrl(url), url).toThrow();
    expect(checkUrl("https://example.com/a").hostname).toBe("example.com");
  });
});
