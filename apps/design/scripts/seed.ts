// Dev seed: the example bakery board in the Acme workspace. Run: pnpm seed
// The people and the workspace come from the account seed: run `pnpm seed` in apps/account first.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { sql } from "drizzle-orm";
import {
  applyPush,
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

// The example board folder, laid out like the local folders agents work in.
const folder = resolve("examples/kalda-board");
const read = (file: string) => readFileSync(resolve(folder, file), "utf8");
const board = JSON.parse(read("board.json")) as {
  title: string;
  brief: string;
  components: string[];
  screens: {
    name: string;
    file: string;
    note?: string;
    section?: string;
    width?: number;
    height?: number;
  }[];
};

const mari = await userId("mari@soroi.test");
const workspaceId = await acmeWorkspaceId();

const created = await createPrototype(
  db,
  { title: board.title, brief: board.brief },
  mari,
  workspaceId,
);
await applyPush(
  db,
  created.id,
  {
    styles: read("styles.css"),
    components: board.components.map((name) => ({
      name,
      code: read(`components/${name}.tsx`),
    })),
    screens: board.screens.map(({ file, ...screen }) => ({
      ...screen,
      code: read(file),
    })),
  },
  { userId: mari, via: "Claude Code" },
);

console.info(`Seeded "${created.title}" (${created.id}).`);
await pool.end();
