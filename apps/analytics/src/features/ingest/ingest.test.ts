import { describe, expect, test } from "vitest";
import {
  browserOf,
  clientIp,
  countryOf,
  deviceOf,
  hostBelongsTo,
  isBot,
  parsePage,
} from "~/features/ingest/ingest";

const chromeMac =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const iphone =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const ipad =
  "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

describe("user agents", () => {
  test("drops bots and empty agents", () => {
    expect(isBot("Googlebot/2.1 (+http://www.google.com/bot.html)")).toBe(true);
    expect(isBot("curl/8.5.0")).toBe(true);
    expect(isBot("")).toBe(true);
    expect(isBot(chromeMac)).toBe(false);
  });

  test("tells devices apart", () => {
    expect(deviceOf(chromeMac)).toBe("desktop");
    expect(deviceOf(iphone)).toBe("mobile");
    expect(deviceOf(ipad)).toBe("tablet");
  });

  test("names the browser", () => {
    expect(browserOf(chromeMac)).toBe("Chrome");
    expect(browserOf(iphone)).toBe("Safari");
    expect(browserOf(`${chromeMac} Edg/130.0`)).toBe("Edge");
  });
});

describe("parsePage", () => {
  test("reads the path, the source and UTM tags of an entry", () => {
    const page = parsePage({
      s: "x",
      n: "pageview",
      u: "https://www.shop.ee/pricing?utm_source=newsletter&utm_campaign=nov",
      r: "https://www.google.com/",
      e: true,
    });
    expect(page).toEqual({
      host: "shop.ee",
      path: "/pricing",
      referrerHost: "google.com",
      entry: true,
      utmSource: "newsletter",
      utmMedium: "",
      utmCampaign: "nov",
    });
  });

  test("a reload from the site itself is not an entry", () => {
    const page = parsePage({
      s: "x",
      n: "pageview",
      u: "https://shop.ee/cart",
      r: "https://shop.ee/",
      e: true,
    });
    expect(page).toMatchObject({ referrerHost: "", entry: false });
  });

  test("a direct visit is an entry without a source", () => {
    const page = parsePage({
      s: "x",
      n: "pageview",
      u: "https://shop.ee/",
      e: true,
    });
    expect(page).toMatchObject({ referrerHost: "", entry: true });
  });

  test("refuses a broken URL", () => {
    expect(parsePage({ s: "x", n: "pageview", u: "not a url" })).toBeNull();
  });
});

describe("request facts", () => {
  test("a page on a subdomain belongs to the site", () => {
    expect(hostBelongsTo("app.shop.ee", "shop.ee")).toBe(true);
    expect(hostBelongsTo("shop.ee", "shop.ee")).toBe(true);
    expect(hostBelongsTo("evilshop.ee", "shop.ee")).toBe(false);
  });

  test("takes the first forwarded address", () => {
    const headers = new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" });
    expect(clientIp(headers)).toBe("1.2.3.4");
  });

  test("reads the country from the proxy header", () => {
    expect(countryOf(new Headers({ "cf-ipcountry": "EE" }))).toBe("EE");
    expect(countryOf(new Headers({ "cf-ipcountry": "XX" }))).toBe("");
    expect(countryOf(new Headers())).toBe("");
  });
});
