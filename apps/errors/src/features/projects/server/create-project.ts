import { randomBytes } from "node:crypto";
import type { PlatformId } from "~/features/docs/platform-ids";
import type { Db } from "~/platform/db";
import { eq } from "drizzle-orm";
import { project } from "~/platform/schema";

function slugify(name: string) {
  return (
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "project"
  );
}

// /api/sdk/events is the SDK's route, so no project may be called "sdk".
const RESERVED = new Set(["sdk"]);

// Project ids are unique across workspaces, so a taken slug gets a number.
export function createProject(
  db: Db,
  input: {
    workspaceId: string;
    name: string;
    platform: PlatformId;
    soroiKeyId?: string;
  },
) {
  const base = slugify(input.name);
  const exists = (candidate: string) =>
    RESERVED.has(candidate) ||
    db
      .select({ id: project.id })
      .from(project)
      .where(eq(project.id, candidate))
      .get();
  let id = base;
  for (let suffix = 2; exists(id); suffix++) id = `${base}-${suffix}`;
  const publicKey = randomBytes(16).toString("hex");
  db.insert(project)
    .values({
      id,
      workspaceId: input.workspaceId,
      name: input.name,
      platform: input.platform,
      publicKey,
      soroiKeyId: input.soroiKeyId,
    })
    .run();
  return { id, publicKey };
}

export function projectDsn(
  baseUrl: string,
  row: { id: string; publicKey: string },
) {
  const base = new URL(baseUrl);
  return `${base.protocol}//${row.publicKey}@${base.host}/${row.id}`;
}
