import { beforeAll, describe, test } from "vitest";
import { expect, openPalette, useBrowser } from "../harness/browser";
import { commit, git, pushedRepo } from "../harness/git";
import { useServer, type User } from "../harness/server";

const server = useServer();
const browsing = useBrowser(server);

let alice: User;
let full = "";

beforeAll(async () => {
  alice = await server.newUser("alice");
  const r = await pushedRepo(server, alice, "shop", {
    "README.md": "# Shop\n",
    "src/cart.ts": "export function total(items) {\n  let sum = 0;\n  for (const i of items) sum += i.price;\n  return sum; // discountMarker\n}\n",
    "src/util/format.ts": "export const money = (n) => n.toFixed(2);\n",
  });
  full = r.repo.fullName;
  await git(r.dir, "checkout", "-q", "-b", "feature");
  await commit(r.dir, { "src/cart.ts": "export function total(items) {\n  return 0;\n}\n" }, "feature cart");
  await git(r.dir, "push", "-q", r.remote, "feature");
  await pushedRepo(server, alice, "billing");
});

describe("command palette", () => {
  test("jumps to another repository", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${full}`);
    const palette = await openPalette(page);
    await page.keyboard.type("billing");
    await palette.getByRole("option", { name: new RegExp(`${alice.username}/billing`) }).click();
    await page.waitForURL(`${server.url}/${alice.username}/billing`);
  });

  test("finds a file and opens it", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${full}`);
    const palette = await openPalette(page);
    await page.keyboard.type("format");
    await expect(palette.getByRole("option", { name: /src\/util\/format\.ts/ })).toBeVisible();
    await page.keyboard.press("Enter");
    await page.waitForURL(`${server.url}/${full}/blob/main/src/util/format.ts`);
    await expect(page.getByRole("row", { name: /toFixed/ })).toBeVisible();
  });

  test("searches code and opens a hit at its line", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${full}`);
    const palette = await openPalette(page);
    await page.keyboard.type("discountMarker");
    await palette.getByRole("option", { name: 'Search code for "discountMarker"' }).click();
    const hit = palette.getByRole("option", { name: /src\/cart\.ts/ });
    await expect(hit).toBeVisible();
    await expect(hit).toContainText("discountMarker");
    await hit.click();
    await page.waitForURL(`${server.url}/${full}/blob/main/src/cart.ts#L4`);
    await expect(page.getByRole("row", { name: /discountMarker/ })).toBeVisible();
  });

  test("code search ignores case and treats option-like text as text", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${full}`);
    const palette = await openPalette(page);
    await page.keyboard.type("DISCOUNTMARKER");
    await palette.getByRole("option", { name: 'Search code for "DISCOUNTMARKER"' }).click();
    await expect(palette.getByRole("option", { name: /src\/cart\.ts/ })).toBeVisible();

    await page.keyboard.press("Escape");
    const again = await openPalette(page);
    await page.keyboard.type("--version");
    await again.getByRole("option", { name: 'Search code for "--version"' }).click();
    await expect(again.getByRole("option", { name: /src\// })).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test(":line jumps to a line on a file page", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${full}/blob/main/src/cart.ts`);
    const palette = await openPalette(page);
    await page.keyboard.type(":3");
    await expect(palette.getByRole("option", { name: "Go to line 3" })).toBeVisible();
    await page.keyboard.press("Enter");
    await page.waitForURL(/#L3$/);

    const again = await openPalette(page);
    await page.keyboard.type("line 2");
    await expect(again.getByRole("option", { name: "Go to line 2" })).toBeVisible();
    await page.keyboard.press("Enter");
    await page.waitForURL(/#L2$/);
  });

  test("switching branch keeps the file you are on", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${full}/blob/main/src/cart.ts`);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "main", exact: true }).click();
    const palette = page.getByRole("dialog");
    await page.keyboard.type("feature");
    await palette.getByRole("option", { name: /feature/ }).first().click();
    await page.waitForURL(`${server.url}/${full}/blob/feature/src/cart.ts`);
    await expect(page.getByRole("row", { name: /return 0;/ })).toBeVisible();
  });

  test("Escape closes the palette", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${full}`);
    await openPalette(page);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});
