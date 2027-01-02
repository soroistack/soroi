// Two people in one meeting, with fake cameras: a member (DEV_LOGIN) and a guest.
// Needs the dev server (pnpm dev), the SFU (pnpm sfu) and DEV_LOGIN in .env.
// Run: pnpm e2e. CHROMIUM=/path/to/chrome picks the browser; SHOTS=dir saves screenshots.
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const base = process.env.BASE_URL ?? "http://meet.soroi.localhost:3235";
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

function chromePath() {
  if (process.env.CHROMIUM) return process.env.CHROMIUM;
  const cache = join(homedir(), ".cache/ms-playwright");
  const dirs = existsSync(cache)
    ? readdirSync(cache)
        .filter((name) => /^chromium-\d+$/.test(name))
        .sort()
    : [];
  for (const dir of dirs.reverse()) {
    const path = join(cache, dir, "chrome-linux64/chrome");
    if (existsSync(path)) return path;
  }
  return undefined;
}

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    "--auto-select-desktop-capture-source=Entire screen",
    "--autoplay-policy=no-user-gesture-required",
  ],
});

const fail = (text) => {
  throw new Error(text);
};

async function expectCount(page, count, who) {
  await page
    .getByTestId("people-count")
    .filter({ hasText: String(count) })
    .waitFor({ timeout: 20_000 })
    .catch(() => fail(`${who} does not see ${count} people`));
}

// True when the tile of `name` plays video with real frames.
async function seesVideoOf(page, name) {
  return page.waitForFunction(
    (who) => {
      const tile = document.querySelector(
        `[data-testid="participant-tile"][data-name="${who}"]`,
      );
      const video = tile?.querySelector("video");
      return Boolean(video && video.videoWidth > 0 && !video.paused);
    },
    name,
    { timeout: 20_000 },
  );
}

const shot = async (page, name) => {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`) });
};

try {
  const member = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  const guest = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  for (const context of [member, guest]) {
    await context.grantPermissions(["camera", "microphone"], { origin: base });
  }

  const a = await member.newPage();
  await a.goto(`${base}/auth/dev`);
  // A cold dev server compiles on the first visit. Clicks before hydration do nothing.
  await a.goto(`${base}/`, { waitUntil: "networkidle" });
  await a.getByRole("button", { name: "New meeting" }).click();
  await a.waitForURL(/\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
  const link = a.url();
  console.info(`Meeting ${link}`);
  await a.locator("video").first().waitFor({ timeout: 15_000 });
  await shot(a, "1-lobby-member");
  const memberName = await a.getByLabel("Your name").inputValue();
  if (!memberName) fail("The member's name is not filled in");
  await a
    .getByText("Your microphone works.")
    .waitFor({ timeout: 10_000 })
    .catch(() => fail("The lobby does not hear the microphone"));

  // Without a camera the browser still asks for the microphone, and it works.
  const noCamera = await member.newPage();
  await noCamera.addInitScript(() => {
    const devices = navigator.mediaDevices;
    const real = devices.getUserMedia.bind(devices);
    devices.getUserMedia = (wants) =>
      wants.video
        ? Promise.reject(new DOMException("", "NotFoundError"))
        : real(wants);
  });
  await noCamera.goto(link);
  await noCamera.getByText("The browser finds no camera.").waitFor();
  await noCamera.getByText("Your microphone works.").waitFor();
  await shot(noCamera, "1-lobby-no-camera");
  await noCamera.close();
  console.info("The lobby checks the microphone, also without a camera.");

  // On a slow connection people press Join before the page's scripts have run.
  const scripts = Promise.withResolvers();
  await a.route("**/*", async (route) => {
    if (route.request().resourceType() === "script") await scripts.promise;
    await route.continue();
  });
  await a.goto(link, { waitUntil: "commit" });
  await a.getByRole("button", { name: "Join", exact: true }).click();
  const joined = a.waitForResponse(
    (response) => response.url().includes("room.join"),
    { timeout: 20_000 },
  );
  scripts.resolve();
  await joined.catch(() => fail("An early press on Join is lost"));
  await a.unroute("**/*");
  console.info("An early press on Join joins the call.");
  await expectCount(a, 1, "The member");

  const b = await guest.newPage();
  await b.goto(link, { waitUntil: "networkidle" });
  if (await b.getByLabel("Your name").inputValue()) fail("A guest gets a name");
  await b.getByLabel("Your name").fill("Gus Guest");
  await shot(b, "2-lobby-guest");
  await b.getByRole("button", { name: "Join", exact: true }).click();

  await expectCount(a, 2, "The member");
  await expectCount(b, 2, "The guest");
  await seesVideoOf(a, "Gus Guest");
  await seesVideoOf(b, memberName);
  const guestTile = a.locator(
    '[data-testid="participant-tile"][data-name="Gus Guest"]',
  );
  if (!(await guestTile.getByText("Guest", { exact: true }).isVisible()))
    fail("The guest has no Guest label");
  console.info("Both see each other's camera.");
  await shot(a, "3-call-member");

  await a.getByRole("button", { name: "Turn the microphone off" }).click();
  await b
    .locator(`[data-testid="participant-tile"][data-name="${memberName}"]`)
    .getByLabel("Microphone off")
    .waitFor({ timeout: 10_000 });
  console.info("The guest sees the member's microphone go off.");

  await a.getByRole("button", { name: "Turn the camera off" }).click();
  await b
    .locator(
      `[data-testid="participant-tile"][data-name="${memberName}"] video`,
    )
    .waitFor({ state: "detached", timeout: 10_000 });
  await a.getByRole("button", { name: "Turn the camera on" }).click();
  await seesVideoOf(b, memberName);
  console.info("Camera off and on again shows for the guest.");

  await a.getByRole("button", { name: "Share your screen" }).click();
  await b.getByText(`${memberName} is sharing`).waitFor({ timeout: 15_000 });
  console.info("The guest sees the shared screen.");
  await shot(b, "4-screen-share-guest");
  await a.getByRole("button", { name: "Stop sharing" }).click();
  await b
    .getByText(`${memberName} is sharing`)
    .waitFor({ state: "detached", timeout: 10_000 });

  await b.getByRole("button", { name: "Leave the meeting" }).click();
  await b.getByRole("heading", { name: "You left the meeting" }).waitFor();
  await expectCount(a, 1, "The member after the guest left");
  console.info("The guest left; the member is alone.");

  await a.goto(`${base}/`);
  await a.getByText(link.split("/").pop()).first().waitFor();
  console.info("The meeting shows in the list.");
  console.info("PASS");
} finally {
  await browser.close();
}
