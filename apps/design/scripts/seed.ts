// Dev seed: a bakery hero prototype with four options in the Acme workspace. Run: pnpm seed
// The people and the workspace come from the account seed: run `pnpm seed` in apps/account first.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { sql } from "drizzle-orm";
import {
  addOptions,
  createPrototype,
} from "~/features/prototypes/server/service";
import { db, pool } from "~/platform/db";

// Plain SQL: the auth package pulls in the suite's SVG logos, which tsx cannot load.
async function userId(email: string) {
  const [found] = (
    await db.execute<{ id: string }>(
      sql`select id from auth.users where email = ${email}`,
    )
  ).rows;
  if (!found)
    throw new Error(
      `${email} is missing. Run \`pnpm seed\` in apps/account first.`,
    );
  return found.id;
}

async function acmeWorkspaceId() {
  const [row] = (
    await db.execute<{ id: string }>(
      sql`select id from auth.workspaces where name = 'Acme'`,
    )
  ).rows;
  if (!row)
    throw new Error(
      "No Acme workspace. Run `pnpm seed` in apps/account first.",
    );
  return row.id;
}

const html = (name: string) =>
  readFileSync(resolve("scripts/seed-options", `${name}.html`), "utf8");

const mari = await userId("mari@soroi.test");
const workspaceId = await acmeWorkspaceId();

const hero = await createPrototype(
  db,
  {
    title: "Kalda bakery hero",
    brief:
      "A new hero for kalda.ee: a small sourdough bakery in Kalamaja. Opening hours, the Saturday market stall, pre-orders. Warm, not rustic kitsch.",
  },
  mari,
  workspaceId,
);
await addOptions(
  db,
  hero.id,
  [
    {
      name: "Split photo",
      note: "Fraunces headline next to a tall bread photo. Calm, reads like a neighbourhood shop.",
      html: html("split-photo"),
    },
    {
      name: "Market stall",
      note: "Dark green and mustard like the market awning. Leads with the Saturday sell-out.",
      html: html("market-stall"),
    },
    {
      name: "Quiet type",
      note: "Type only, Newsreader with mono times. For people who already know the bakery.",
      html: html("quiet-type"),
    },
    {
      name: "Order card",
      note: "Full photo with a pre-order card on top. Pushes the evening orders.",
      html: html("order-card"),
    },
  ],
  { userId: mari, via: "Claude Code" },
);

await createPrototype(
  db,
  {
    title: "Spring menu newsletter header",
    brief:
      "Header for the March newsletter. Rhubarb buns are back; mention the Easter pre-orders.",
  },
  mari,
  workspaceId,
);

console.info(`Seeded "${hero.title}" (${hero.id}).`);
await pool.end();
