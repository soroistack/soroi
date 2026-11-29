import type { Viewer } from "~/features/accounts/accounts";
import type { Failure } from "~/features/repos/server/service";
import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import { validUsername } from "~/features/accounts/accounts";
import { user } from "~/features/accounts/server/auth-schema";
import { namespaces, orgMembers, repos } from "~/features/repos/server/schema";
import { listInNamespace } from "~/features/repos/server/service";
import { db, first, run, withTransaction } from "~/platform/db";
import { suiteMode } from "~/platform/env";

// A team workspace is a namespace of kind "org". Members create repos in it and push to all its repos.
// Owners also manage members, and get admin access to its repos. A user's personal workspace is their
// own namespace.

const fail = (status: Failure["status"], message: string): Failure => ({
  ok: false,
  status,
  message,
});

const inSoroiAccount = () =>
  fail(403, "Manage this workspace in Soroi Account");

// The personal workspace first, then the team workspaces the viewer belongs to. Suite mode has no
// personal workspaces: every repo belongs to a Soroi workspace.
export async function listWorkspaces(viewer: Viewer) {
  const groups = await db
    .select({
      slug: namespaces.slug,
      name: namespaces.displayName,
      role: orgMembers.role,
    })
    .from(orgMembers)
    .innerJoin(namespaces, eq(namespaces.id, orgMembers.namespaceId))
    .where(eq(orgMembers.userId, viewer.id))
    .orderBy(asc(namespaces.slug));
  if (suiteMode) return groups.map((g) => ({ ...g, personal: undefined }));
  return [
    {
      slug: viewer.username,
      name: viewer.username,
      role: "owner" as const,
      personal: true as boolean | undefined,
    },
    ...groups.map((g) => ({ ...g, personal: undefined })),
  ];
}

export async function createWorkspace(
  viewer: Viewer,
  input: { slug?: string; name?: string },
) {
  if (suiteMode) return inSoroiAccount();
  const slug = (input.slug ?? "").trim().toLowerCase();
  if (!validUsername(slug))
    return fail(
      400,
      "The workspace path can use a to z, 0 to 9 and dashes, up to 39 characters",
    );
  const name = (input.name ?? "").trim() || slug;
  if (name.length > 80)
    return fail(400, "The workspace name can have up to 80 characters");
  const [taken] = await db
    .select({ id: namespaces.id })
    .from(namespaces)
    .where(eq(sql`lower(${namespaces.slug})`, slug))
    .limit(1);
  if (taken)
    return fail(409, "That path is taken by a user or another workspace");
  await withTransaction(function* (tx) {
    const row = yield* first(
      tx
        .insert(namespaces)
        .values({ slug, kind: "org", displayName: name })
        .returning({ id: namespaces.id }),
    );
    if (!row) throw new Error("The new workspace is missing.");
    yield* run(
      tx
        .insert(orgMembers)
        .values({ namespaceId: row.id, userId: viewer.id, role: "owner" }),
    );
  });
  return {
    ok: true as const,
    workspace: { slug, name, role: "owner" as const },
  };
}

async function ownerCount(namespaceId: number) {
  const [row] = await db
    .select({ n: count() })
    .from(orgMembers)
    .where(
      and(
        eq(orgMembers.namespaceId, namespaceId),
        eq(orgMembers.role, "owner"),
      ),
    );
  return row?.n ?? 0;
}

// Adds a member or changes their role. Owners and instance admins only. A workspace always keeps an owner.
export async function setMember(
  viewer: Viewer,
  slug: string,
  username: string,
  role: string,
) {
  const [ns] = await db
    .select({
      id: namespaces.id,
      kind: namespaces.kind,
      soroiWorkspaceId: namespaces.soroiWorkspaceId,
    })
    .from(namespaces)
    .where(eq(sql`lower(${namespaces.slug})`, slug.toLowerCase()))
    .limit(1);
  if (ns?.kind !== "org") return fail(404, "Not found");
  if (ns.soroiWorkspaceId) return inSoroiAccount();
  const [mine] = await db
    .select({ role: orgMembers.role })
    .from(orgMembers)
    .where(
      and(eq(orgMembers.namespaceId, ns.id), eq(orgMembers.userId, viewer.id)),
    )
    .limit(1);
  if (!viewer.isAdmin && mine?.role !== "owner")
    return fail(403, "You do not have access");
  if (role !== "member" && role !== "owner")
    return fail(400, "Role must be member or owner");
  const [target] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.username, username.trim().toLowerCase()))
    .limit(1);
  if (!target) return fail(400, "No user with that username");
  const [current] = await db
    .select({ role: orgMembers.role })
    .from(orgMembers)
    .where(
      and(eq(orgMembers.namespaceId, ns.id), eq(orgMembers.userId, target.id)),
    )
    .limit(1);
  if (
    current?.role === "owner" &&
    role !== "owner" &&
    (await ownerCount(ns.id)) <= 1
  )
    return fail(400, "A workspace needs at least one owner");
  await db
    .insert(orgMembers)
    .values({ namespaceId: ns.id, userId: target.id, role })
    .onConflictDoUpdate({
      target: [orgMembers.namespaceId, orgMembers.userId],
      set: { role },
    });
  return { ok: true as const };
}

async function namespaceBySlug(slug: string) {
  const [ns] = await db
    .select()
    .from(namespaces)
    .where(eq(sql`lower(${namespaces.slug})`, slug.toLowerCase()))
    .limit(1);
  return ns ?? null;
}

async function memberRole(namespaceId: number, userId: string) {
  const [row] = await db
    .select({ role: orgMembers.role })
    .from(orgMembers)
    .where(
      and(
        eq(orgMembers.namespaceId, namespaceId),
        eq(orgMembers.userId, userId),
      ),
    )
    .limit(1);
  return row?.role ?? null;
}

export async function listMembers(namespaceId: number) {
  const rows = await db
    .select({
      userId: orgMembers.userId,
      username: user.username,
      role: orgMembers.role,
    })
    .from(orgMembers)
    .innerJoin(user, eq(user.id, orgMembers.userId))
    .where(eq(orgMembers.namespaceId, namespaceId))
    .orderBy(desc(orgMembers.role), asc(user.username));
  return rows.map((r) => ({ ...r, username: r.username ?? "" }));
}

export type WorkspaceTab = "repos" | "members" | "settings";

// A workspace page: a team workspace or a user's personal one. Visitors see only repositories.
// Members also see the members, and owners the settings. Any other tab falls back to repositories.
export async function workspacePage(
  viewer: Viewer | null,
  slug: string,
  wanted: string,
) {
  const ns = await namespaceBySlug(slug);
  if (!ns) return null;
  const list = await listInNamespace(viewer, ns.id);
  const personal = ns.kind === "user" && !!viewer && ns.userId === viewer.id;
  const role =
    ns.kind === "org" && viewer
      ? await memberRole(ns.id, viewer.id)
      : personal
        ? ("owner" as const)
        : null;
  let tab: WorkspaceTab = "repos";
  if (ns.kind === "org" && role) {
    if (wanted === "members") tab = "members";
    if (wanted === "settings" && role === "owner" && !ns.soroiWorkspaceId)
      tab = "settings";
  }
  return {
    namespace: {
      slug: ns.slug,
      kind: ns.kind,
      displayName: ns.displayName,
    },
    repos: list,
    role,
    personal,
    // Soroi Account manages this workspace's members, name and deletion.
    managed: ns.soroiWorkspaceId !== null,
    tab,
    members: ns.kind === "org" && role ? await listMembers(ns.id) : [],
  };
}

// Owners only. Instance admins too, as for adding members.
async function ownedWorkspace(viewer: Viewer, slug: string) {
  const ns = await namespaceBySlug(slug);
  if (ns?.kind !== "org") return fail(404, "Not found");
  if (ns.soroiWorkspaceId) return inSoroiAccount();
  if (!viewer.isAdmin && (await memberRole(ns.id, viewer.id)) !== "owner")
    return fail(403, "You do not have access");
  return { ok: true as const, ns };
}

export async function removeMember(
  viewer: Viewer,
  slug: string,
  userId: string,
) {
  const owned = await ownedWorkspace(viewer, slug);
  if (!owned.ok) return owned;
  const removed = await withTransaction(function* (tx) {
    const target = yield* first(
      tx
        .select({ role: orgMembers.role })
        .from(orgMembers)
        .where(
          and(
            eq(orgMembers.namespaceId, owned.ns.id),
            eq(orgMembers.userId, userId),
          ),
        ),
    );
    if (target?.role === "owner") {
      const owners = yield* first(
        tx
          .select({ n: count() })
          .from(orgMembers)
          .where(
            and(
              eq(orgMembers.namespaceId, owned.ns.id),
              eq(orgMembers.role, "owner"),
            ),
          ),
      );
      if ((owners?.n ?? 0) <= 1) return false;
    }
    yield* run(
      tx
        .delete(orgMembers)
        .where(
          and(
            eq(orgMembers.namespaceId, owned.ns.id),
            eq(orgMembers.userId, userId),
          ),
        ),
    );
    return true;
  });
  if (!removed) return fail(400, "A workspace needs at least one owner");
  return { ok: true as const };
}

export async function renameWorkspace(
  viewer: Viewer,
  slug: string,
  name: string,
) {
  const owned = await ownedWorkspace(viewer, slug);
  if (!owned.ok) return owned;
  const trimmed = name.trim();
  if (trimmed === "" || trimmed.length > 80)
    return fail(400, "The workspace name can have up to 80 characters");
  await db
    .update(namespaces)
    .set({ displayName: trimmed })
    .where(eq(namespaces.id, owned.ns.id));
  return { ok: true as const };
}

// Only an empty workspace can be deleted, so no repo goes by accident.
export async function deleteWorkspace(viewer: Viewer, slug: string) {
  const owned = await ownedWorkspace(viewer, slug);
  if (!owned.ok) return owned;
  const deleted = await withTransaction(function* (tx) {
    const held = yield* first(
      tx
        .select({ n: count() })
        .from(repos)
        .where(eq(repos.namespaceId, owned.ns.id)),
    );
    if ((held?.n ?? 0) > 0) return false;
    yield* run(tx.delete(namespaces).where(eq(namespaces.id, owned.ns.id)));
    return true;
  });
  if (!deleted)
    return fail(400, "Delete or move the workspace's repositories first");
  return { ok: true as const };
}
