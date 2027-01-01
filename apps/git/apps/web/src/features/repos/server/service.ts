import { rm } from "node:fs/promises";
import type { Viewer } from "~/features/accounts/accounts";
import type { CreateRepoInput, Role } from "~/features/repos/repos";
import { and, desc, eq, exists, inArray, or, sql } from "drizzle-orm";
import { user } from "~/features/accounts/server/auth-schema";
import {
  repoMessages,
  ROLES,
  roleAtLeast,
  validRepoName,
} from "~/features/repos/repos";
import {
  collaborators,
  namespaces,
  orgMembers,
  repos,
} from "~/features/repos/server/schema";
import { db } from "~/platform/db";
import { suiteMode } from "~/platform/env";
import { git, initBare, repoDir } from "~/platform/git";

export interface Failure {
  ok: false;
  status: 400 | 401 | 403 | 404 | 409;
  message: string;
}

const fail = (status: Failure["status"], message: string): Failure => ({
  ok: false,
  status,
  message,
});

const repoColumns = {
  id: repos.id,
  namespaceId: repos.namespaceId,
  namespace: namespaces.slug,
  nsKind: namespaces.kind,
  nsUserId: namespaces.userId,
  name: repos.name,
  description: repos.description,
  isPrivate: repos.isPrivate,
  createdAt: repos.createdAt,
  pushedAt: repos.pushedAt,
  mirrorUrl: repos.mirrorUrl,
  linkIntegrationId: repos.linkIntegrationId,
  linkProvider: repos.linkProvider,
  linkPath: repos.linkPath,
  linkProjectId: repos.linkProjectId,
  linkUrl: repos.linkUrl,
  linkWebUrl: repos.linkWebUrl,
};

type RepoRow = Awaited<ReturnType<typeof selectRepos>>[number];
export type Repo = RepoRow & { dir: string };

function withDir(row: RepoRow): Repo {
  return { ...row, dir: repoDir(row.id) };
}

function selectRepos() {
  return db
    .select(repoColumns)
    .from(repos)
    .innerJoin(namespaces, eq(namespaces.id, repos.namespaceId));
}

// The highest role the viewer has. Owners, workspace owners and instance admins get admin, workspace
// members get write, and anyone gets read on a public repo.
export async function roleFor(
  viewer: Viewer | null,
  repo: Repo,
): Promise<Role> {
  let best: Role = repo.isPrivate ? "none" : "read";
  if (!viewer) return best;
  if (viewer.isAdmin || repo.nsUserId === viewer.id) return "admin";
  const raise = (role: Role) => {
    if (ROLES.indexOf(role) > ROLES.indexOf(best)) best = role;
  };
  if (repo.nsKind === "org") {
    const [member] = await db
      .select({ role: orgMembers.role })
      .from(orgMembers)
      .where(
        and(
          eq(orgMembers.namespaceId, repo.namespaceId),
          eq(orgMembers.userId, viewer.id),
        ),
      )
      .limit(1);
    if (member?.role === "owner") return "admin";
    if (member) raise("write");
  }
  const [collab] = await db
    .select({ role: collaborators.role })
    .from(collaborators)
    .where(
      and(
        eq(collaborators.repoId, repo.id),
        eq(collaborators.userId, viewer.id),
      ),
    )
    .limit(1);
  if (collab) raise(collab.role);
  return best;
}

// Returns the repo only when the viewer can read it. A hidden repo looks the same as a missing one.
export async function findRepo(
  viewer: Viewer | null,
  namespace: string,
  name: string,
) {
  const [row] = await selectRepos()
    .where(
      and(
        eq(sql`lower(${namespaces.slug})`, namespace.toLowerCase()),
        eq(sql`lower(${repos.name})`, name.toLowerCase()),
      ),
    )
    .limit(1);
  if (!row) return null;
  const repo = withDir(row);
  const role = await roleFor(viewer, repo);
  if (!roleAtLeast(role, "read")) return null;
  return { repo, role };
}

// Loads a repo without an access check. Only internal calls from gitd use it, never a request path.
export async function repoById(id: number) {
  const [row] = await selectRepos().where(eq(repos.id, id)).limit(1);
  return row ? withDir(row) : null;
}

async function namespaceBySlug(slug: string) {
  const [row] = await db
    .select()
    .from(namespaces)
    .where(eq(sql`lower(${namespaces.slug})`, slug.toLowerCase()))
    .limit(1);
  return row ?? null;
}

async function canCreateIn(viewer: Viewer, ns: typeof namespaces.$inferSelect) {
  if (viewer.isAdmin || ns.userId === viewer.id) return true;
  if (ns.kind !== "org") return false;
  const [member] = await db
    .select({ role: orgMembers.role })
    .from(orgMembers)
    .where(
      and(eq(orgMembers.namespaceId, ns.id), eq(orgMembers.userId, viewer.id)),
    )
    .limit(1);
  return Boolean(member);
}

export async function createRepo(viewer: Viewer, input: CreateRepoInput) {
  const name = (input.name ?? "").trim();
  if (!validRepoName(name)) return fail(400, repoMessages.badName);
  const requested = input.namespace?.trim() ?? "";
  const ns = await namespaceBySlug(
    requested === "" ? await defaultNamespace(viewer) : requested,
  );
  if (!ns) return fail(404, repoMessages.notFound);
  if (!(await canCreateIn(viewer, ns)))
    return fail(403, repoMessages.forbidden);
  const [taken] = await db
    .select({ id: repos.id })
    .from(repos)
    .where(
      and(
        eq(repos.namespaceId, ns.id),
        eq(sql`lower(${repos.name})`, name.toLowerCase()),
      ),
    )
    .limit(1);
  if (taken) return fail(409, repoMessages.taken);

  const [row] = await db
    .insert(repos)
    .values({
      namespaceId: ns.id,
      name,
      description: (input.description ?? "").trim(),
      isPrivate: input.isPrivate ?? true,
    })
    .returning({ id: repos.id });
  if (!row) throw new Error("The new repo is missing.");
  try {
    await initBare(repoDir(row.id));
  } catch (error) {
    await db.delete(repos).where(eq(repos.id, row.id));
    throw error;
  }
  const repo = await repoById(row.id);
  if (!repo) throw new Error("The new repo is missing.");
  return { ok: true as const, repo };
}

// The viewer's own repos and the ones shared with them, newest activity first. Other people's public
// repos are left out.
export async function listForViewer(
  viewer: Viewer,
  workspace: string | null = null,
) {
  const rows = await selectRepos()
    .where(
      and(
        workspace === null ? undefined : eq(namespaces.slug, workspace),
        or(
          eq(namespaces.userId, viewer.id),
          exists(
            db
              .select({ one: sql`1` })
              .from(collaborators)
              .where(
                and(
                  eq(collaborators.repoId, repos.id),
                  eq(collaborators.userId, viewer.id),
                ),
              ),
          ),
          exists(
            db
              .select({ one: sql`1` })
              .from(orgMembers)
              .where(
                and(
                  eq(orgMembers.namespaceId, repos.namespaceId),
                  eq(orgMembers.userId, viewer.id),
                ),
              ),
          ),
        ),
      ),
    )
    .orderBy(
      desc(sql`coalesce(${repos.pushedAt}, ${repos.createdAt})`),
      desc(repos.id),
    )
    .limit(200);
  return rows.map(withDir);
}

// The repos of one namespace that the viewer can see, newest activity first.
export async function listInNamespace(
  viewer: Viewer | null,
  namespaceId: number,
) {
  const visible = viewer
    ? viewer.isAdmin
      ? undefined
      : or(
          eq(repos.isPrivate, false),
          eq(namespaces.userId, viewer.id),
          exists(
            db
              .select({ one: sql`1` })
              .from(collaborators)
              .where(
                and(
                  eq(collaborators.repoId, repos.id),
                  eq(collaborators.userId, viewer.id),
                ),
              ),
          ),
          exists(
            db
              .select({ one: sql`1` })
              .from(orgMembers)
              .where(
                and(
                  eq(orgMembers.namespaceId, repos.namespaceId),
                  eq(orgMembers.userId, viewer.id),
                ),
              ),
          ),
        )
    : eq(repos.isPrivate, false);
  const rows = await selectRepos()
    .where(and(eq(repos.namespaceId, namespaceId), visible))
    .orderBy(
      desc(sql`coalesce(${repos.pushedAt}, ${repos.createdAt})`),
      desc(repos.id),
    );
  return rows.map(withDir);
}

export async function listPublic() {
  const rows = await selectRepos()
    .where(eq(repos.isPrivate, false))
    .orderBy(
      desc(sql`coalesce(${repos.pushedAt}, ${repos.createdAt})`),
      desc(repos.id),
    )
    .limit(100);
  return rows.map(withDir);
}

export async function defaultBranch(dir: string) {
  const res = await git(dir, ["symbolic-ref", "--short", "HEAD"]);
  return res.ok ? res.stdout.toString("utf8").trim() : "main";
}

export async function isEmpty(dir: string) {
  const res = await git(dir, [
    "for-each-ref",
    "--count=1",
    "--format=%(refname)",
  ]);
  return !res.ok || res.stdout.toString("utf8").trim() === "";
}

interface Update {
  name?: string;
  description?: string;
  isPrivate?: boolean;
  defaultBranch?: string;
}

export async function updateRepo(repo: Repo, role: Role, input: Update) {
  if (!roleAtLeast(role, "admin")) return fail(403, repoMessages.forbidden);
  const changes: Partial<typeof repos.$inferInsert> = {};
  if (input.name !== undefined) {
    const name = input.name.trim();
    if (!validRepoName(name)) return fail(400, repoMessages.badName);
    const [taken] = await db
      .select({ id: repos.id })
      .from(repos)
      .where(
        and(
          eq(repos.namespaceId, repo.namespaceId),
          eq(sql`lower(${repos.name})`, name.toLowerCase()),
        ),
      )
      .limit(1);
    if (taken && taken.id !== repo.id) return fail(409, repoMessages.taken);
    changes.name = name;
  }
  if (input.defaultBranch !== undefined) {
    const branch = input.defaultBranch;
    const ref = `refs/heads/${branch}`;
    const exists = await git(repo.dir, [
      "rev-parse",
      "--verify",
      "--quiet",
      "--end-of-options",
      ref,
    ]);
    if (!exists.ok || branch.startsWith("-"))
      return fail(400, "No branch with that name");
    const set = await git(repo.dir, ["symbolic-ref", "HEAD", ref]);
    if (!set.ok) throw new Error(`Could not set HEAD: ${set.stderr}`);
  }
  if (input.description !== undefined)
    changes.description = input.description.trim();
  if (input.isPrivate !== undefined) changes.isPrivate = input.isPrivate;
  if (Object.keys(changes).length > 0) {
    await db.update(repos).set(changes).where(eq(repos.id, repo.id));
  }
  return { ok: true as const, name: changes.name ?? repo.name };
}

export async function deleteRepo(repo: Repo, role: Role) {
  if (!roleAtLeast(role, "admin")) return fail(403, repoMessages.forbidden);
  await db.delete(repos).where(eq(repos.id, repo.id));
  await rm(repo.dir, { recursive: true, force: true });
  return { ok: true as const };
}

export async function markPushed(repoId: number) {
  await db
    .update(repos)
    .set({ pushedAt: new Date() })
    .where(eq(repos.id, repoId));
}

export async function listCollaborators(repoId: number) {
  return db
    .select({
      userId: collaborators.userId,
      username: user.username,
      role: collaborators.role,
    })
    .from(collaborators)
    .innerJoin(user, eq(user.id, collaborators.userId))
    .where(eq(collaborators.repoId, repoId))
    .orderBy(user.username);
}

// Adds the user or changes their role. Repo admins only.
export async function setCollaborator(
  repo: Repo,
  role: Role,
  username: string,
  newRole: string,
) {
  if (!roleAtLeast(role, "admin")) return fail(403, repoMessages.forbidden);
  if (newRole !== "read" && newRole !== "write" && newRole !== "admin") {
    return fail(400, "Role must be read, write or admin");
  }
  const [target] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.username, username.trim().toLowerCase()))
    .limit(1);
  if (!target) return fail(400, "No user with that username");
  if (target.id === repo.nsUserId)
    return fail(400, "The owner already has full access");
  await db
    .insert(collaborators)
    .values({ repoId: repo.id, userId: target.id, role: newRole })
    .onConflictDoUpdate({
      target: [collaborators.repoId, collaborators.userId],
      set: { role: newRole },
    });
  return { ok: true as const };
}

export async function removeCollaborator(
  repo: Repo,
  role: Role,
  userId: string,
) {
  if (!roleAtLeast(role, "admin")) return fail(403, repoMessages.forbidden);
  await db
    .delete(collaborators)
    .where(
      and(eq(collaborators.repoId, repo.id), eq(collaborators.userId, userId)),
    );
  return { ok: true as const };
}

// The personal namespace. Suite mode has none, so it takes the viewer's first workspace.
async function defaultNamespace(viewer: Viewer) {
  if (!suiteMode) return viewer.username;
  return (await creatableNamespaces(viewer))[0] ?? "";
}

export async function creatableNamespaces(viewer: Viewer) {
  const rows = await db
    .select({ slug: namespaces.slug })
    .from(namespaces)
    .leftJoin(
      orgMembers,
      and(
        eq(orgMembers.namespaceId, namespaces.id),
        eq(orgMembers.userId, viewer.id),
      ),
    )
    .where(
      or(eq(namespaces.userId, viewer.id), eq(orgMembers.userId, viewer.id)),
    )
    .orderBy(namespaces.slug);
  if (suiteMode) return rows.map((r) => r.slug);
  return [
    viewer.username,
    ...rows.map((r) => r.slug).filter((s) => s !== viewer.username),
  ];
}

// The repos a user can push to without instance admin rights: their own, write and admin
// collaborations, and every repo of a workspace they belong to.
export async function pushableRepoIds(userId: string, among?: number[]) {
  if (among?.length === 0) return new Set<number>();
  const rows = await db
    .select({ id: repos.id })
    .from(repos)
    .innerJoin(namespaces, eq(namespaces.id, repos.namespaceId))
    .where(
      and(
        among ? inArray(repos.id, among) : undefined,
        or(
          eq(namespaces.userId, userId),
          exists(
            db
              .select({ one: sql`1` })
              .from(collaborators)
              .where(
                and(
                  eq(collaborators.repoId, repos.id),
                  eq(collaborators.userId, userId),
                  inArray(collaborators.role, ["write", "admin"]),
                ),
              ),
          ),
          exists(
            db
              .select({ one: sql`1` })
              .from(orgMembers)
              .where(
                and(
                  eq(orgMembers.namespaceId, repos.namespaceId),
                  eq(orgMembers.userId, userId),
                ),
              ),
          ),
        ),
      ),
    );
  return new Set(rows.map((r) => r.id));
}

export async function ownedRepoIds(userId: string, among: number[]) {
  const rows = await db
    .select({ id: repos.id })
    .from(repos)
    .innerJoin(namespaces, eq(namespaces.id, repos.namespaceId))
    .leftJoin(
      orgMembers,
      and(
        eq(orgMembers.namespaceId, repos.namespaceId),
        eq(orgMembers.userId, userId),
      ),
    )
    .where(
      and(
        inArray(repos.id, among),
        or(eq(namespaces.userId, userId), eq(orgMembers.role, "owner")),
      ),
    );
  return new Set(rows.map((r) => r.id));
}
