import { sql } from "drizzle-orm";
import { sampleRound, sampleVariants } from "~/features/designs/samples";
import {
  addCopies,
  addDesigns,
  createPost,
  openRequest,
  pick,
} from "~/features/posts/server/service";
import { db, pool } from "~/platform/db";
import { post } from "~/platform/schema";

// Adds demo posts to the Acme workspace from sample designs. The app itself never makes designs.
// The people and the workspace come from the account seed: run `pnpm seed` in apps/account first.
const WORKSPACE = "Acme";
const OWNER = "mari@soroi.test";

const POSTS = [
  {
    title: "Spring sale: 20% off every plan",
    brand: "Acme",
    brief:
      "Acme makes invoicing simple for freelancers. Spring sale: 20% off every plan until April 30. Sign up in two minutes, no card needed.",
    link: "https://acme.example/spring",
  },
  {
    title: "Hiring a product designer",
    brand: "Acme",
    brief:
      "We hire a product designer in Tallinn or remote in the EU. Small team, real ownership, fair pay.",
    link: "https://acme.example/jobs/designer",
  },
];

const workspace = await db
  .execute<{ id: string }>(
    sql`select id from auth.workspaces where name = ${WORKSPACE}`,
  )
  .then((result) => result.rows[0]);
const owner = await db
  .execute<{ id: string }>(
    sql`select id from auth.users where email = ${OWNER}`,
  )
  .then((result) => result.rows[0]);
if (!workspace || !owner)
  throw new Error(
    "No Acme workspace or Mari. Run `pnpm seed` in apps/account first.",
  );

await db
  .delete(post)
  .where(
    sql`${post.workspaceId} = ${workspace.id} and ${post.title} in ${POSTS.map((row) => row.title)}`,
  );

for (const [i, fields] of POSTS.entries()) {
  const row = await createPost(db, {
    ...fields,
    workspaceId: workspace.id,
    userId: owner.id,
  });
  const first = sampleRound(fields);
  const designIds = await addDesigns(db, row.id, first.designs);
  const copyIds = await addCopies(db, row.id, first.copies);
  // The first post is ready to export: picked design and copy, plus one iterated round.
  if (i === 0 && designIds[0] && copyIds[1]) {
    const variants = sampleVariants(first.designs[0]!);
    await addDesigns(db, row.id, variants, {
      parentId: designIds[0],
      instruction: "bolder",
    });
    await pick(db, row.id, { designId: designIds[0], copyId: copyIds[1] });
  }
  // The second post waits for the team's AI agent, to try the MCP flow.
  if (i === 1) {
    await openRequest(db, row.id, {
      kind: "copies",
      instruction: "shorter",
      designId: null,
    });
  }
  console.info(`${fields.title}: ${row.id}`);
}

await pool.end();
console.info(`Seeded ${POSTS.length} posts in ${WORKSPACE}.`);
