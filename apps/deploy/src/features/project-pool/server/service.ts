import type {
  AddProjectInput,
  ReplaceProjectTokenInput,
  UpdateProjectInput,
} from "~/features/project-pool/project-pool";
import type { Db, DbOrTx } from "~/platform/db";
import type { Secret } from "~/platform/encryption";
import { and, asc, count, eq, ne } from "drizzle-orm";
import { pickProjectForWorkspace } from "~/features/project-pool/server/project-placement";
import { HetznerProject } from "~/features/project-pool/server/schema";
import {
  countWorkspacesPerProject,
  lockWorkspaceForPlacement,
  setWorkspaceProject,
} from "~/features/workspaces/server/service";
import { secrets } from "~/platform/secrets";

// Checks a token against Hetzner before Orbit stores it. The Hetzner provider supplies the real one.
export type ValidateProjectToken = (
  token: string,
) => Promise<{ ok: true } | { ok: false; reason: string }>;

// Every column except encryptedToken. Only getProjectToken reads the token.
const projectColumns = {
  id: HetznerProject.id,
  name: HetznerProject.name,
  purpose: HetznerProject.purpose,
  maxWorkspaces: HetznerProject.maxWorkspaces,
  acceptsWorkspaces: HetznerProject.acceptsWorkspaces,
  createdAt: HetznerProject.createdAt,
  updatedAt: HetznerProject.updatedAt,
};

export async function listProjects(db: DbOrTx) {
  const projects = await db
    .select(projectColumns)
    .from(HetznerProject)
    .orderBy(asc(HetznerProject.name));
  const counts = await countWorkspacesPerProject(
    db,
    projects.map((project) => project.id),
  );
  return projects.map((project) => ({
    ...project,
    workspaceCount: counts.get(project.id) ?? 0,
  }));
}

export async function getProject(db: DbOrTx, projectId: string) {
  const [project] = await db
    .select(projectColumns)
    .from(HetznerProject)
    .where(eq(HetznerProject.id, projectId));
  if (!project) return null;
  const counts = await countWorkspacesPerProject(db, [project.id]);
  return { ...project, workspaceCount: counts.get(project.id) ?? 0 };
}

export async function countProjects(db: DbOrTx) {
  const rows = await db
    .select({
      acceptsWorkspaces: HetznerProject.acceptsWorkspaces,
      total: count(),
    })
    .from(HetznerProject)
    .groupBy(HetznerProject.acceptsWorkspaces);
  return {
    total: rows.reduce((sum, row) => sum + row.total, 0),
    acceptingWorkspaces: rows.find((row) => row.acceptsWorkspaces)?.total ?? 0,
  };
}

export async function addProject(
  db: DbOrTx,
  input: AddProjectInput,
  validateToken: ValidateProjectToken,
) {
  if (await nameTaken(db, input.name)) return nameTakenResult;
  const check = await validateToken(input.token);
  if (!check.ok) return invalidTokenResult(check.reason);
  const [project] = await db
    .insert(HetznerProject)
    .values({
      name: input.name,
      purpose: input.purpose,
      maxWorkspaces: input.maxWorkspaces,
      acceptsWorkspaces: input.acceptsWorkspaces,
      encryptedToken: secrets.encrypt(input.token),
    })
    .onConflictDoNothing({ target: HetznerProject.name })
    .returning(projectColumns);
  if (!project) return nameTakenResult;
  return { ok: true as const, project };
}

export async function updateProject(db: DbOrTx, input: UpdateProjectInput) {
  if (await nameTaken(db, input.name, input.projectId)) return nameTakenResult;
  const [project] = await db
    .update(HetznerProject)
    .set({
      name: input.name,
      maxWorkspaces: input.maxWorkspaces,
      acceptsWorkspaces: input.acceptsWorkspaces,
    })
    .where(eq(HetznerProject.id, input.projectId))
    .returning(projectColumns);
  if (!project) return notFoundResult;
  return { ok: true as const, project };
}

export async function replaceProjectToken(
  db: DbOrTx,
  input: ReplaceProjectTokenInput,
  validateToken: ValidateProjectToken,
) {
  const check = await validateToken(input.token);
  if (!check.ok) return invalidTokenResult(check.reason);
  const [project] = await db
    .update(HetznerProject)
    .set({ encryptedToken: secrets.encrypt(input.token) })
    .where(eq(HetznerProject.id, input.projectId))
    .returning({ id: HetznerProject.id });
  if (!project) return notFoundResult;
  return { ok: true as const };
}

// The only reader of the token. Providers call it. Never return its result through tRPC.
export async function getProjectToken(
  db: DbOrTx,
  projectId: string,
): Promise<Secret> {
  const [row] = await db
    .select({ encryptedToken: HetznerProject.encryptedToken })
    .from(HetznerProject)
    .where(eq(HetznerProject.id, projectId));
  if (!row) throw new Error(`Hetzner project ${projectId} does not exist.`);
  return secrets.decrypt(row.encryptedToken);
}

// Places a workspace in the least-loaded "workspaces" project with free slots.
// Locks the candidate projects so parallel placements cannot overfill one project.
export function assignWorkspaceToProject(db: Db, workspaceId: string) {
  return db.transaction(async (tx) => {
    const workspace = await lockWorkspaceForPlacement(tx, workspaceId);
    if (!workspace)
      return { ok: false as const, reason: "workspace_not_found" as const };
    if (workspace.hetznerProjectId) {
      return { ok: true as const, projectId: workspace.hetznerProjectId };
    }
    const projects = await tx
      .select({
        id: HetznerProject.id,
        maxWorkspaces: HetznerProject.maxWorkspaces,
      })
      .from(HetznerProject)
      .where(
        and(
          eq(HetznerProject.purpose, "workspaces"),
          eq(HetznerProject.acceptsWorkspaces, true),
        ),
      )
      .orderBy(asc(HetznerProject.id))
      .for("update");
    const counts = await countWorkspacesPerProject(
      tx,
      projects.map((project) => project.id),
    );
    const project = pickProjectForWorkspace(
      projects.map((candidate) => ({
        ...candidate,
        workspaceCount: counts.get(candidate.id) ?? 0,
      })),
    );
    if (!project) return { ok: false as const, reason: "no_capacity" as const };
    await setWorkspaceProject(tx, workspaceId, project.id);
    return { ok: true as const, projectId: project.id };
  });
}

async function nameTaken(db: DbOrTx, name: string, exceptId?: string) {
  const [row] = await db
    .select({ id: HetznerProject.id })
    .from(HetznerProject)
    .where(
      and(
        eq(HetznerProject.name, name),
        exceptId ? ne(HetznerProject.id, exceptId) : undefined,
      ),
    );
  return Boolean(row);
}

const nameTakenResult = { ok: false as const, reason: "name_taken" as const };
const notFoundResult = { ok: false as const, reason: "not_found" as const };

function invalidTokenResult(message: string) {
  return { ok: false as const, reason: "invalid_token" as const, message };
}
