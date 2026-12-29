import { eq, sql } from "drizzle-orm";
import { normalizeCopy } from "~/features/copies/copy";
import { createLanguage } from "~/features/languages/server/service";
import { createPostType } from "~/features/post-types/server/service";
import {
  addCopies,
  addDesigns,
  createPost,
  pick,
} from "~/features/posts/server/service";
import {
  addItem,
  addProfile,
  finishRun,
  logStep,
  saveBrief,
  startRun,
} from "~/features/social/server/service";
import { db, pool } from "~/platform/db";
import {
  language,
  post,
  postType,
  socialProfile,
  socialRun,
} from "~/platform/schema";

import { ACME_LANGUAGE, ACME_POST_TYPES, EXAMPLES } from "./examples";

// Adds the hand-made example posts to the Acme workspace, so the app works without an AI agent.
// The people and the workspace come from the account seed: run `pnpm seed` in apps/account first.
const WORKSPACE = "Acme";
const OWNER = "mari@soroi.test";
// Titles of earlier seeds, removed too.
const OLD_TITLES = [
  "Winter tyre change, book now",
  "Layout check",
  "Webinar: get paid on time",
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
await db
  .delete(postType)
  .where(
    sql`${postType.workspaceId} = ${workspace.id} and ${postType.name} in ${ACME_POST_TYPES.map((row) => row.name)}`,
  );
for (const type of ACME_POST_TYPES) {
  await createPostType(db, {
    workspaceId: workspace.id,
    languageId: house.id,
    name: type.name,
    spec: type.spec,
  });
}

// Oldest first, so the list shows the first example on top.
for (const example of [...EXAMPLES].reverse()) {
  const { designs, copies, variants, picked, inLanguage, ...fields } = example;
  const row = await createPost(db, {
    ...fields,
    languageId: inLanguage ? house.id : null,
    workspaceId: workspace.id,
    userId: owner.id,
  });
  const designIds = await addDesigns(db, row.id, designs);
  const copyIds = await addCopies(db, row.id, copies.map(normalizeCopy));
  if (variants) {
    designIds.push(
      ...(await addDesigns(db, row.id, variants.designs, {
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

const actor = {
  workspaceId: workspace.id,
  userId: owner.id,
  agentName: "Claude Code",
};
await db.delete(socialRun).where(eq(socialRun.workspaceId, workspace.id));
await db
  .delete(socialProfile)
  .where(eq(socialProfile.workspaceId, workspace.id));
await saveBrief(
  db,
  actor,
  "Acme makes invoicing for freelancers. Look for people who ask how to get paid on time or which invoicing tool to use. Short, friendly answers. Say that we make it.",
);
await addProfile(db, actor, { network: "instagram", handle: "acme.invoices" });
await addProfile(db, actor, { network: "bluesky", handle: "acme.example" });
await addProfile(db, actor, { network: "reddit", handle: "acme_invoices" });
const run = await startRun(db, actor);
await logStep(
  db,
  workspace.id,
  run.id,
  "Searched Reddit for late invoices. 9 threads, 1 fits.",
);
await addItem(db, workspace.id, run.id, {
  kind: "reply",
  network: "reddit",
  url: "https://www.reddit.com/r/freelance/comments/demo1/",
  title: "Client pays 40 days late every time, what do you do?",
  why: "Asks how to get paid on time, which is what we do.",
  draft:
    "What helped me: a due date of 7 days instead of 30, and a reminder the day before, not after. I make an invoicing tool that sends those by itself, but a calendar entry works too.",
});
await finishRun(db, workspace.id, run.id, {
  summary: "1 thread from Reddit.",
  failed: false,
});

await pool.end();
console.info(`Seeded ${EXAMPLES.length} example posts in ${WORKSPACE}.`);
