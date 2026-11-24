import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect as pwExpect, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { afterAll, beforeAll } from "vitest";
import type { Server, User } from "./server";

export { pwExpect as expect };
export type { Page };

const cachedChrome =
  "/home/kaarel/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell";
// Without ACCEPTANCE_CHROME or the cached shell, Playwright uses the browser that `playwright install` put in place (CI does that).
const executablePath = process.env.ACCEPTANCE_CHROME || (existsSync(cachedChrome) ? cachedChrome : undefined);

// At most two browsers run at once across all test files, to keep memory low.
const maxBrowsers = Number(process.env.ACCEPTANCE_BROWSERS ?? 2);
const lockDir = join(tmpdir(), "plaingit-acc-browser-slots");

function alive(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function takeSlot(): Promise<string> {
  mkdirSync(lockDir, { recursive: true });
  for (;;) {
    for (let i = 0; i < maxBrowsers; i++) {
      const slot = join(lockDir, `slot-${i}`);
      try {
        mkdirSync(slot);
        writeFileSync(join(slot, "pid"), String(process.pid));
        return slot;
      } catch {
        // Taken. A slot of a dead process is free again.
        try {
          const pid = Number(readFileSync(join(slot, "pid"), "utf8"));
          if (pid && !alive(pid)) rmSync(slot, { recursive: true, force: true });
        } catch {
          // The owner is still writing its pid.
        }
      }
    }
    await new Promise((r) => setTimeout(r, 200));
  }
}

export type Browsing = {
  browser: Browser;
  // page opens a fresh context. With a user, it logs in through the login form first.
  page(user?: User, opts?: { colorScheme?: "light" | "dark" }): Promise<Page>;
};

// useBrowser starts a headless Chromium for the test file. It never opens a window.
export function useBrowser(server: Server): Browsing {
  const holder = {} as Browsing;
  const contexts: BrowserContext[] = [];
  const sessions = new Map<string, any>();
  let slot = "";
  beforeAll(async () => {
    slot = await takeSlot();
    const browser = await chromium.launch({ executablePath, headless: true, args: ["--no-sandbox"] });
    holder.browser = browser;
    holder.page = async (user, opts = {}) => {
      const storageState = user ? sessions.get(user.username) : undefined;
      const ctx = await browser.newContext({ baseURL: server.url, colorScheme: opts.colorScheme ?? "light", storageState, viewport: { width: 1280, height: 900 } });
      ctx.setDefaultTimeout(10_000);
      contexts.push(ctx);
      const page = await ctx.newPage();
      if (user && !storageState) {
        await login(page, user);
        sessions.set(user.username, await ctx.storageState());
      }
      return page;
    };
  });
  afterAll(async () => {
    for (const c of contexts) await c.close().catch(() => {});
    await holder.browser?.close();
    if (slot) rmSync(slot, { recursive: true, force: true });
  });
  return holder;
}

// login signs in through the form a person uses.
export async function login(page: Page, user: { username: string; password: string }) {
  await page.goto("/login");
  await page.getByLabel(/username or email/i).fill(user.username);
  await page.getByLabel(/^password/i).fill(user.password);
  await page.getByRole("button", { name: /^log in$/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

// openPalette waits for the page to settle, then opens the command palette with the keyboard.
export async function openPalette(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.keyboard.press("Control+K");
  const dialog = page.getByRole("dialog");
  await pwExpect(dialog).toBeVisible();
  return dialog;
}

// contrast returns the WCAG contrast ratio between an element's text color and the background behind it.
// A canvas turns any CSS color (oklch, color-mix and so on) into sRGB.
export async function contrast(locator: Locator): Promise<number> {
  return locator.first().evaluate((el) => {
    const ctx = document.createElement("canvas").getContext("2d")!;
    const rgba = (color: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = "#000";
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      return Array.from(ctx.getImageData(0, 0, 1, 1).data);
    };
    let bg: number[] | null = null;
    for (let node: Element | null = el; node; node = node.parentElement) {
      const c = rgba(getComputedStyle(node).backgroundColor);
      if (getComputedStyle(node).backgroundColor !== "rgba(0, 0, 0, 0)" && c[3] > 200) {
        bg = c;
        break;
      }
    }
    bg ??= rgba(getComputedStyle(document.body).backgroundColor);
    const fg = rgba(getComputedStyle(el).color);
    const lum = ([r, g, b]: number[]) => {
      const f = (v: number) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  });
}

// backgroundLuminance is the relative luminance of the page background, 0 for black and 1 for white.
export async function backgroundLuminance(page: Page): Promise<number> {
  return page.evaluate(() => {
    const ctx = document.createElement("canvas").getContext("2d")!;
    ctx.fillStyle = getComputedStyle(document.body).backgroundColor;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data).map((v) => v / 255);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  });
}
