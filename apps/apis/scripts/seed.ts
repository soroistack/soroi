import type { Actor } from "~/platform/actor";
import { eq } from "drizzle-orm";
import { project } from "~/features/projects/server/schema";
import { createProject, patchDoc } from "~/features/projects/server/service";
import {
  choose,
  chooseServer,
  publish,
  setAddress,
} from "~/features/publishing/server/service";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

import { bikes, cafe, loyalty } from "./demo-apis";

// Demo APIs for local work and landing shots, in the workspace of SEED_WORKSPACE (default "Acme").
// It deletes that workspace's API projects first.
if (env.APP_ENV === "production") throw new Error("Never seed production.");

const workspaceName = process.env.SEED_WORKSPACE ?? "Acme";
const { rows: owners } = await pool.query<{
  user_id: string;
  workspace_id: string;
}>(
  "select m.user_id, m.workspace_id from auth.members m join auth.workspaces w on w.id = m.workspace_id where w.name = $1 and m.role = 'owner' limit 1",
  [workspaceName],
);
if (!owners[0])
  throw new Error(`No workspace "${workspaceName}". Run Account's seed first.`);
const owner: Actor = {
  userId: owners[0].user_id,
  workspaceId: owners[0].workspace_id,
  isAdmin: true,
};

await db.delete(project).where(eq(project.workspaceId, owner.workspaceId));
await createProject(db, owner, bikes, "file");
const { id } = await createProject(db, owner, cafe, "agent");
await setAddress(db, owner, { id, slug: "rannakohvik" });
await choose(db, owner, {
  id,
  keys: ["PUT /admin/products/{id}/stock", "POST /admin/refunds"],
  shown: false,
});
await chooseServer(db, owner, {
  id,
  url: "https://api.rannakohvik.test",
  shown: true,
});
await publish(db, owner, { id, version: 1 });
await patchDoc(db, owner, id, loyalty, "agent");
await pool.end();
console.info(`Seeded APIs in ${workspaceName}.`);
