import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, test } from "vitest";

const script = readFileSync("public/script.js", "utf8");

// The promise on the landing page: one tag under 2 KB.
test("the tracking script stays under 2 KB", () => {
  expect(Buffer.byteLength(script)).toBeLessThan(2048);
});

function pageview(href: string, referrer: string) {
  const sent: string[] = [];
  const url = new URL(href);
  runInNewContext(script, {
    URL,
    addEventListener: () => undefined,
    document: {
      referrer,
      currentScript: {
        src: "https://analytics.test/script.js",
        getAttribute: (name: string) => (name === "data-site" ? "abc" : null),
        hasAttribute: () => false,
      },
    },
    history: { pushState: () => undefined },
    location: { href, pathname: url.pathname, hostname: url.hostname },
    navigator: { sendBeacon: (_: string, body: string) => sent.push(body) },
  });
  expect(sent).toHaveLength(1);
  return JSON.parse(sent[0] ?? "") as { u: string; r: string | null };
}

test("secrets in the address never leave the page", () => {
  expect(
    pageview(
      "https://shop.test/s/abcdefghij0123456789?token=secret&utm_source=mail#key",
      "https://shop.test/reset?token=secret#key",
    ),
  ).toMatchObject({
    u: "https://shop.test/s/***?utm_source=mail",
    r: "https://shop.test/reset",
  });
  expect(pageview("https://shop.test/pricing", "")).toMatchObject({
    u: "https://shop.test/pricing",
    r: null,
  });
});
