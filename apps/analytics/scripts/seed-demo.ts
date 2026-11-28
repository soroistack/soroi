// Seeds a demo account with apps and 30 days of visits, so the overview has something to show.
// Development only. Run again to replace the demo apps: `pnpm db:seed [email]`.
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { and, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";

import { account, user } from "../src/features/accounts/server/auth-schema";
import { event } from "../src/features/ingest/server/schema";
import { site } from "../src/features/sites/server/schema";

if ((process.env.APP_ENV ?? "development") !== "development") {
  throw new Error("The demo seed runs only with APP_ENV=development.");
}

const email = process.argv[2] ?? "demo@glance.test";
const password = "glance-demo-2026";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  options: "-c timezone=UTC",
});
const db = drizzle({ client: pool, casing: "snake_case" });

// A seeded random source, so every run draws the same demo.
let state = 20261125;
function random() {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function pick<T>(items: [T, number][]): T {
  const total = items.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = random() * total;
  for (const [item, weight] of items) {
    roll -= weight;
    if (roll <= 0) return item;
  }
  const last = items.at(-1);
  if (!last) throw new Error("pick needs items");
  return last[0];
}

interface DemoApp {
  name: string;
  domain: string;
  tag: string;
  base: number;
  // Visitors on day `d` (0 = 29 days ago, 29 = today) as a multiple of base.
  shape: (d: number) => number;
  paths: string[];
  liveNow?: number;
  days?: number;
}

const weekly = (d: number) => (d % 7 === 5 || d % 7 === 6 ? 0.7 : 1.08);

const apps: DemoApp[] = [
  {
    name: "Dokkr",
    domain: "dokkr.dev",
    tag: "Products",
    base: 420,
    shape: (d) => weekly(d) * (0.85 + d * 0.012),
    paths: [
      "/",
      "/pricing",
      "/docs",
      "/docs/apps",
      "/docs/databases",
      "/blog/launch",
      "/sign-up",
    ],
    liveNow: 6,
  },
  {
    name: "PlainGit",
    domain: "plaingit.dev",
    tag: "Products",
    base: 160,
    // A Hacker News post three days ago.
    shape: (d) => weekly(d) * (d >= 26 ? 3.4 - (d - 26) * 0.55 : 1),
    paths: ["/", "/download", "/docs", "/docs/self-host", "/pricing"],
    liveNow: 3,
  },
  {
    name: "Copydeck",
    domain: "copydeck.app",
    tag: "Products",
    base: 75,
    shape: (d) => weekly(d) * (1 + Math.sin(d / 4) * 0.1),
    paths: ["/", "/templates", "/pricing", "/editor"],
  },
  {
    name: "Kohvik Lumi",
    domain: "kohviklumi.ee",
    tag: "Clients",
    base: 140,
    shape: (d) => (d % 7 === 4 || d % 7 === 5 ? 1.5 : 0.9),
    paths: ["/", "/menuu", "/broneeri", "/kontakt", "/menuu/hommik"],
    liveNow: 2,
  },
  {
    name: "Tartu Bike Rental",
    domain: "tartubike.ee",
    tag: "Clients",
    base: 110,
    // The season ended this week.
    shape: (d) => weekly(d) * (d < 24 ? 1.1 : 0.5),
    paths: ["/", "/rattad", "/hinnad", "/broneeri", "/kkk"],
  },
  {
    name: "Studio Vaher",
    domain: "studiovaher.ee",
    tag: "Clients",
    base: 35,
    shape: weekly,
    paths: ["/", "/tood", "/meist", "/kontakt"],
  },
  {
    name: "Recipe Box",
    domain: "recipebox.app",
    tag: "Side projects",
    base: 48,
    shape: (d) => 0.9 + random() * 0.3,
    paths: [
      "/",
      "/recipes",
      "/recipes/pancakes",
      "/recipes/borscht",
      "/recipes/kama",
    ],
  },
  {
    name: "Hex Forge",
    domain: "hexforge.io",
    tag: "Side projects",
    base: 30,
    shape: (d) => 1 + d * 0.04,
    paths: ["/", "/play", "/leaderboard", "/changelog"],
    liveNow: 1,
    days: 9,
  },
  {
    name: "Pocket Planner",
    domain: "pocketplanner.app",
    tag: "Side projects",
    base: 0,
    shape: () => 0,
    paths: ["/"],
  },
];

const sources: [{ referrer: string; utm?: string }, number][] = [
  [{ referrer: "" }, 34],
  [{ referrer: "https://www.google.com/" }, 30],
  [{ referrer: "https://news.ycombinator.com/" }, 6],
  [{ referrer: "https://www.reddit.com/" }, 5],
  [{ referrer: "https://github.com/" }, 6],
  [{ referrer: "https://x.com/" }, 4],
  [{ referrer: "https://duckduckgo.com/" }, 5],
  [{ referrer: "", utm: "newsletter" }, 6],
  [{ referrer: "https://www.linkedin.com/" }, 4],
];
const countries: [string, number][] = [
  ["EE", 30],
  ["FI", 12],
  ["DE", 11],
  ["US", 14],
  ["GB", 7],
  ["SE", 6],
  ["LV", 5],
  ["LT", 4],
  ["NL", 4],
  ["FR", 3],
  ["", 4],
];
const devices: [[string, string], number][] = [
  [["desktop", "Chrome"], 34],
  [["desktop", "Firefox"], 9],
  [["desktop", "Safari"], 10],
  [["desktop", "Edge"], 6],
  [["mobile", "Safari"], 21],
  [["mobile", "Chrome"], 15],
  [["tablet", "Safari"], 5],
];

type EventRow = typeof event.$inferInsert;

function visitsFor(siteId: string, app: DemoApp, now: Date): EventRow[] {
  const rows: EventRow[] = [];
  const today = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  const days = app.days ?? 30;
  for (let d = 30 - days; d < 30; d++) {
    const dayStart = today - (29 - d) * 86_400_000;
    // Today is only partly over.
    const share = d === 29 ? (now.getTime() - dayStart) / 86_400_000 : 1;
    const count = Math.round(
      app.base * app.shape(d) * (0.9 + random() * 0.2) * share,
    );
    for (let v = 0; v < count; v++) {
      const visitor = randomUUID().slice(0, 22);
      const span = Math.max(
        1,
        (d === 29 ? now.getTime() - dayStart : 86_400_000) - 600_000,
      );
      let at = dayStart + Math.floor(random() * span);
      const source = pick(sources);
      const [device, browser] = pick(devices);
      const country = pick(countries);
      const views = 1 + Math.floor(random() * random() * 5);
      const common = { siteId, country, device, browser, visitorId: visitor };
      for (let p = 0; p < views; p++) {
        const path =
          p === 0
            ? pick(app.paths.map((x, i) => [x, i === 0 ? 5 : 2]))
            : pick(app.paths.map((x) => [x, 1]));
        const entry = p === 0;
        rows.push({
          ...common,
          at: new Date(at),
          name: "pageview",
          path,
          entry,
          referrerHost:
            entry && source.referrer
              ? new URL(source.referrer).hostname.replace(/^www\./, "")
              : "",
          utmSource: entry ? (source.utm ?? "") : "",
          utmMedium: entry && source.utm ? "email" : "",
        });
        at += 20_000 + Math.floor(random() * 120_000);
      }
    }
  }
  for (let v = 0; v < (app.liveNow ?? 0); v++) {
    rows.push({
      siteId,
      at: new Date(now.getTime() - Math.floor(random() * 240_000)),
      name: "pageview",
      path: app.paths[0] ?? "/",
      entry: true,
      country: pick(countries),
      device: "desktop",
      browser: "Chrome",
      visitorId: randomUUID().slice(0, 22),
    });
  }
  return rows;
}

async function ensureUser() {
  const [existing] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, email));
  if (existing) return existing.id;
  const id = randomUUID();
  await db.insert(user).values({
    id,
    email,
    name: email.split("@")[0] ?? "demo",
    emailVerified: true,
  });
  await db.insert(account).values({
    id: randomUUID(),
    userId: id,
    accountId: id,
    providerId: "credential",
    password: await hashPassword(password),
  });
  console.log(`Created ${email} with password ${password}`);
  return id;
}

async function main() {
  const ownerId = await ensureUser();
  const domains = apps.map((a) => a.domain);
  await db
    .delete(site)
    .where(and(eq(site.ownerId, ownerId), inArray(site.domain, domains)));
  const now = new Date();
  let total = 0;
  for (const app of apps) {
    const [row] = await db
      .insert(site)
      .values({ ownerId, name: app.name, domain: app.domain, tag: app.tag })
      .returning({ id: site.id });
    if (!row) throw new Error("Insert returned no site");
    const rows = visitsFor(row.id, app, now);
    for (let i = 0; i < rows.length; i += 2000) {
      await db.insert(event).values(rows.slice(i, i + 2000));
    }
    total += rows.length;
    console.log(`${app.name.padEnd(20)} ${rows.length} events`);
  }
  console.log(`Seeded ${apps.length} apps and ${total} events for ${email}.`);
  await pool.end();
}

await main();
