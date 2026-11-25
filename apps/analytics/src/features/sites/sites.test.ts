import { describe, expect, test } from "vitest";
import { normalizeDomain, siteInput, snippet } from "~/features/sites/sites";

describe("normalizeDomain", () => {
  test("strips scheme, www, port and path", () => {
    expect(normalizeDomain("https://www.Shop.ee:8080/a?b=1")).toBe("shop.ee");
    expect(normalizeDomain(" app.dokkr.dev ")).toBe("app.dokkr.dev");
  });
});

describe("siteInput", () => {
  test("accepts a name and a domain", () => {
    const parsed = siteInput.parse({ name: "Shop", domain: "shop.ee" });
    expect(parsed).toEqual({ name: "Shop", domain: "shop.ee", tag: "" });
  });

  test("refuses a host without a dot", () => {
    expect(siteInput.safeParse({ name: "Shop", domain: "shop" }).success).toBe(
      false,
    );
  });
});

test("snippet loads the script with the site id", () => {
  expect(snippet("https://glance.test", "abc")).toBe(
    '<script defer data-site="abc" src="https://glance.test/script.js"></script>',
  );
});
