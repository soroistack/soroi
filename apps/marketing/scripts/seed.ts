import { sql } from "drizzle-orm";
import { normalizeCopy } from "~/features/copies/copy";
import { normalizeSpec } from "~/features/designs/spec";
import { createLanguage } from "~/features/languages/server/service";
import {
  addCopies,
  addDesigns,
  createPost,
  pick,
} from "~/features/posts/server/service";
import { db, pool } from "~/platform/db";
import { language, post } from "~/platform/schema";

import { ACME_LANGUAGE, EXAMPLES } from "./examples";

// Adds the hand-made example posts to the Acme workspace, so the app works without an AI agent.
// The people and the workspace come from the account seed: run `pnpm seed` in apps/account first.
const WORKSPACE = "Acme";
const OWNER = "mari@soroi.test";
// Titles of earlier seeds, removed too.
const OLD_TITLES = ["Winter tyre change, book now", "Layout check"];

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

const titles = [...EXAMPLES.map((row) => row.title), ...OLD_TITLES];
await db
  .delete(post)
  .where(
    sql`${post.workspaceId} = ${workspace.id} and ${post.title} in ${titles}`,
  );

await db
  .delete(language)
  .where(
    sql`${language.workspaceId} = ${workspace.id} and ${language.name} = ${ACME_LANGUAGE.name}`,
  );
const house = await createLanguage(db, workspace.id, ACME_LANGUAGE);

// Oldest first, so the list shows the first example on top.
for (const example of [...EXAMPLES].reverse()) {
  const { designs, copies, variants, picked, inLanguage, ...fields } = example;
  const row = await createPost(db, {
    ...fields,
    languageId: inLanguage ? house.id : null,
    workspaceId: workspace.id,
    userId: owner.id,
  });
  const designIds = await addDesigns(db, row.id, designs.map(normalizeSpec));
  const copyIds = await addCopies(db, row.id, copies.map(normalizeCopy));
  if (variants) {
    designIds.push(
      ...(await addDesigns(db, row.id, variants.designs.map(normalizeSpec), {
        parentId: designIds[variants.from],
        instruction: variants.instruction,
      })),
    );
  }
  if (picked) {
    await pick(db, row.id, {
      designId: designIds[picked.design],
      copyId: copyIds[picked.copy],
    });
  }
  console.info(`${example.title}: ${row.id}`);
}

await pool.end();
console.info(`Seeded ${EXAMPLES.length} example posts in ${WORKSPACE}.`);
