import { expect, test } from "vitest";
import { findSite } from "~/features/mcp/site-ref";

const sites = [
  {
    id: "1b6f3c1e-0000-4000-8000-000000000001",
    domain: "shop.ee",
    name: "Shop",
  },
  {
    id: "1b6f3c1e-0000-4000-8000-000000000002",
    domain: "blog.dev",
    name: "Blog",
  },
];

test("findSite matches an id, a domain in any form or a name", () => {
  expect(findSite(sites, "1b6f3c1e-0000-4000-8000-000000000002")?.name).toBe(
    "Blog",
  );
  expect(findSite(sites, "https://www.shop.ee/")?.name).toBe("Shop");
  expect(findSite(sites, "blog")?.domain).toBe("blog.dev");
  expect(findSite(sites, "nope.ee")).toBeNull();
});
