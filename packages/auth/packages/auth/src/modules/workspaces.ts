import { type Core, type RequestContext, assertSameOrigin, limit, link, normalizeEmail, requireEmail, validEmail } from "../core.js";
import { randomToken, sha256 } from "../crypto.js";
import type { Db } from "../db.js";
import { AuthException } from "../errors.js";
import { lockMainEmail, requireSession } from "../sessions.js";
import type { User } from "../types.js";

const INVITE_SECONDS = 7 * 24 * 3600;

export type Workspace = { id: string; name: string; createdAt: Date };
export type Membership = { workspace: Workspace; role: string };
export type Member = {
  user: Pick<User, "id" | "email" | "name" | "image">;
  role: string;
  joinedAt: Date;
  /** The colour the member picked for this workspace, or null for automatic. */
  color: string | null;
};
export type Invite = { email: string; role: string; expiresAt: Date; createdAt: Date };

const isUuid = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

function guard(core: Core) {
  if (!core.modules.workspaces) throw new AuthException("method_disabled");
}

const rank = (core: Core, role: string) => {
  const index = core.roles.indexOf(role);
  return index === -1 ? Number.POSITIVE_INFINITY : index;
};

/** True when `role` is `min` or higher. Roles are listed highest first. */
export const atLeast = (core: Core, role: string, min: string) => rank(core, role) <= rank(core, min);

function checkRole(core: Core, role: unknown): string {
  if (typeof role !== "string" || !core.roles.includes(role)) throw new AuthException("invalid_input");
  return role;
}

function checkName(name: unknown): string {
  if (typeof name !== "string" || !name.trim() || name.length > 200) throw new AuthException("invalid_input");
  return name.trim();
}

const toWorkspace = (row: { id: string; name: string; created_at: string }): Workspace => ({
  id: row.id,
  name: row.name,
  createdAt: new Date(row.created_at),
});

async function membership(core: Core, userId: string, workspaceId: string | null | undefined): Promise<Membership | null> {
  if (!isUuid(workspaceId)) return null;
  const [row] = await core.db.query<{ id: string; name: string; created_at: string; role: string }>(
    `select w.id::text, w.name, w.created_at, m.role from ${core.s}.members m
     join ${core.s}.workspaces w on w.id = m.workspace_id
     where m.user_id = $1::uuid and m.workspace_id = $2::uuid`,
    [userId, workspaceId],
  );
  return row ? { workspace: toWorkspace(row), role: row.role } : null;
}

/**
 * The workspace to act on: the given one, or the session's active one.
 * `write` refuses API tokens. A token tied to a workspace cannot reach any other workspace.
 */
async function resolve(core: Core, ctx: RequestContext, workspaceId: string | undefined, min?: string, write = false) {
  guard(core);
  const current = await requireSession(core, ctx, { browser: write });
  const target = workspaceId ?? current.session.workspaceId;
  const bound = current.session.method === "token" ? current.session.workspaceId : null;
  if (bound && target !== bound) throw new AuthException(workspaceId ? "not_found" : "forbidden");
  const member = await membership(core, current.user.id, target);
  if (!member) throw new AuthException(workspaceId ? "not_found" : "forbidden");
  if (min && !atLeast(core, member.role, min)) throw new AuthException("forbidden");
  return { ...current, ...member };
}

export async function current(core: Core, ctx: RequestContext): Promise<Membership | null> {
  guard(core);
  const { user, session } = await requireSession(core, ctx);
  return membership(core, user.id, session.workspaceId);
}

/** Use in loaders and server functions. Throws `not_signed_in` or `forbidden`. */
export async function requireMember(core: Core, ctx: RequestContext, options: { role?: string; workspaceId?: string } = {}) {
  if (options.role) checkRole(core, options.role);
  const { user, session, workspace, role } = await resolve(core, ctx, options.workspaceId, options.role);
  return { user, session, workspace, role };
}

export async function list(core: Core, ctx: RequestContext): Promise<Membership[]> {
  guard(core);
  const { user, session } = await requireSession(core, ctx);
  const bound = session.method === "token" ? session.workspaceId : null;
  const rows = await core.db.query<{ id: string; name: string; created_at: string; role: string }>(
    `select w.id::text, w.name, w.created_at, m.role from ${core.s}.members m
     join ${core.s}.workspaces w on w.id = m.workspace_id
     where m.user_id = $1::uuid and ($2::uuid is null or w.id = $2::uuid) order by w.created_at`,
    [user.id, bound],
  );
  return rows.map((row) => ({ workspace: toWorkspace(row), role: row.role }));
}

/** Makes the creator the owner and switches the session to the new workspace. */
export async function create(core: Core, ctx: RequestContext, input: { name: string }) {
  guard(core);
  assertSameOrigin(core, ctx);
  const { user, session } = await requireSession(core, ctx, { browser: true });
  const name = checkName(input?.name);
  await limit(core, `workspace-create:${user.id}`, 20, 3600);
  const workspace = await core.db.transaction(async (tx) => {
    const [row] = await tx.query<{ id: string; name: string; created_at: string }>(
      `insert into ${core.s}.workspaces (name) values ($1) returning id::text, name, created_at`,
      [name],
    );
    await tx.query(`insert into ${core.s}.members (workspace_id, user_id, role) values ($1::uuid, $2::uuid, $3)`, [
      row!.id,
      user.id,
      core.roles[0],
    ]);
    if (session.method !== "token") {
      await tx.query(`update ${core.s}.sessions set workspace_id = $2::uuid where id = $1`, [session.id, row!.id]);
    }
    return toWorkspace(row!);
  });
  session.workspaceId = workspace.id;
  return { ok: true as const, workspace };
}

export async function switchTo(core: Core, ctx: RequestContext, input: { workspaceId: string }) {
  guard(core);
  assertSameOrigin(core, ctx);
  const { user, session } = await requireSession(core, ctx, { browser: true });
  const member = await membership(core, user.id, input?.workspaceId);
  if (!member) throw new AuthException("not_found");
  if (session.method === "token") throw new AuthException("forbidden");
  await core.db.query(`update ${core.s}.sessions set workspace_id = $2::uuid where id = $1`, [session.id, member.workspace.id]);
  session.workspaceId = member.workspace.id;
  return { ok: true as const, ...member };
}

export async function rename(core: Core, ctx: RequestContext, input: { name: string; workspaceId?: string }) {
  assertSameOrigin(core, ctx);
  const { workspace } = await resolve(core, ctx, input?.workspaceId, core.manageRole, true);
  const name = checkName(input?.name);
  await core.db.query(`update ${core.s}.workspaces set name = $2 where id = $1::uuid`, [workspace.id, name]);
  return { ok: true as const, workspace: { ...workspace, name } };
}

export async function remove(core: Core, ctx: RequestContext, input: { workspaceId?: string } = {}) {
  assertSameOrigin(core, ctx);
  const { workspace } = await resolve(core, ctx, input?.workspaceId, core.roles[0], true);
  await core.db.query(`delete from ${core.s}.workspaces where id = $1::uuid`, [workspace.id]);
  return { ok: true as const };
}

export async function members(core: Core, ctx: RequestContext, input: { workspaceId?: string } = {}): Promise<Member[]> {
  const { workspace } = await resolve(core, ctx, input?.workspaceId);
  // Soroi Account adds the color and name columns. to_jsonb reads them, and gives null where they do not exist.
  // A name and an e-mail set for the workspace replace the ones of the account.
  const rows = await core.db.query<{ id: string; email: string; name: string | null; image: string | null; role: string; created_at: string; color: string | null }>(
    `select u.id::text, coalesce(to_jsonb(m)->>'email', u.email) as email, coalesce(nullif(to_jsonb(m)->>'name', ''), u.name) as name, u.image, m.role, m.created_at,
     to_jsonb(m)->>'color' as color from ${core.s}.members m
     join ${core.s}.users u on u.id = m.user_id where m.workspace_id = $1::uuid order by m.created_at`,
    [workspace.id],
  );
  return rows
    .map((row) => ({
      user: { id: row.id, email: row.email, name: row.name, image: row.image },
      role: row.role,
      joinedAt: new Date(row.created_at),
      color: row.color,
    }))
    .sort((a, b) => rank(core, a.role) - rank(core, b.role));
}

/** The confirmed e-mail that the other members see. Null shows the main one, also after it changes. */
export async function setEmail(core: Core, ctx: RequestContext, input: { email: string | null; workspaceId?: string }) {
  assertSameOrigin(core, ctx);
  const { user, workspace } = await resolve(core, ctx, input?.workspaceId, undefined, true);
  const email = input?.email === null ? null : normalizeEmail(String(input?.email ?? ""));
  await core.db.transaction(async (tx) => {
    if (email !== null && !(await ownsEmail(core, tx, user.id, email))) throw new AuthException("not_found");
    await tx.query(`update ${core.s}.members set email = $3 where workspace_id = $1::uuid and user_id = $2::uuid`, [workspace.id, user.id, email]);
  });
  return { ok: true as const };
}

/** "main" or "extra" when the address is confirmed on this user's account. Holds the user row until the transaction ends. */
async function ownsEmail(core: Core, tx: Db, userId: string, email: string): Promise<"main" | "extra" | null> {
  if ((await lockMainEmail(core, tx, userId)) === email) return "main";
  const [extra] = await tx.query(`select 1 from ${core.s}.user_emails where user_id = $1::uuid and email = $2`, [userId, email]);
  return extra ? "extra" : null;
}

/** Admins and up can invite. Nobody can invite someone above their own role, or as owner. */
export async function invite(core: Core, ctx: RequestContext, input: { email: string; role: string; workspaceId?: string }) {
  assertSameOrigin(core, ctx);
  const { user, workspace, role: myRole } = await resolve(core, ctx, input?.workspaceId, core.manageRole, true);
  if (!user.emailVerified) throw new AuthException("email_not_verified");
  requireEmail(core);
  const role = checkRole(core, input?.role);
  if (role === core.roles[0] || !atLeast(core, myRole, role)) throw new AuthException("forbidden");
  if (typeof input?.email !== "string") throw new AuthException("invalid_input");
  const email = normalizeEmail(input.email);
  if (!validEmail(email)) throw new AuthException("invalid_email");
  await limit(core, `invite:${user.id}`, 50, 3600);
  await limit(core, `invite-workspace:${workspace.id}`, 100, 86_400);
  await storeAndSendInvite(core, { workspace, inviter: user, email, role });
  return { ok: true as const };
}

/**
 * Server-side invite for apps that act for a member without a browser session (phone apps, MCP).
 * The caller has already checked who `invitedBy` is. The same rules as `invite` apply to that member.
 * `next` is where the invite page sends the person after they join.
 */
export async function inviteAs(
  core: Core,
  input: { workspaceId: string; invitedBy: string; email: string; role: string; next?: string },
) {
  guard(core);
  if (!isUuid(input?.invitedBy)) throw new AuthException("not_found");
  const member = await membership(core, input.invitedBy, input.workspaceId);
  if (!member) throw new AuthException("not_found");
  if (!atLeast(core, member.role, core.manageRole)) throw new AuthException("forbidden");
  const [user] = await core.db.query<{ email: string; name: string | null; verified: boolean }>(
    `select email, name, email_verified_at is not null as verified from ${core.s}.users where id = $1::uuid`,
    [input.invitedBy],
  );
  if (!user) throw new AuthException("not_found");
  if (!user.verified) throw new AuthException("email_not_verified");
  requireEmail(core);
  const role = checkRole(core, input.role);
  if (role === core.roles[0] || !atLeast(core, member.role, role)) throw new AuthException("forbidden");
  if (typeof input.email !== "string") throw new AuthException("invalid_input");
  const email = normalizeEmail(input.email);
  if (!validEmail(email)) throw new AuthException("invalid_email");
  await limit(core, `invite:${input.invitedBy}`, 50, 3600);
  await limit(core, `invite-workspace:${member.workspace.id}`, 100, 86_400);
  await storeAndSendInvite(core, {
    workspace: member.workspace,
    inviter: { id: input.invitedBy, name: user.name, email: user.email },
    email,
    role,
    next: input.next,
  });
  return { ok: true as const };
}

async function storeAndSendInvite(
  core: Core,
  input: { workspace: Workspace; inviter: { id: string; name: string | null; email: string }; email: string; role: string; next?: string },
) {
  const { workspace, inviter: user, email, role } = input;
  const [already] = await core.db.query(
    `select 1 from ${core.s}.members m join ${core.s}.users u on u.id = m.user_id where m.workspace_id = $1::uuid
     and (u.email = $2 or exists (select 1 from ${core.s}.user_emails e where e.user_id = u.id and e.email = $2))`,
    [workspace.id, email],
  );
  if (already) throw new AuthException("already_member");
  const [shown] = await core.db.query<{ email: string }>(
    `select email from ${core.s}.members where workspace_id = $1::uuid and user_id = $2::uuid and email is not null`,
    [workspace.id, user.id],
  );
  const token = randomToken();
  await core.db.query(
    `insert into ${core.s}.invites (id, workspace_id, email, role, invited_by, expires_at)
     values ($1, $2::uuid, $3, $4, $5::uuid, now() + make_interval(secs => $6::int))
     on conflict (workspace_id, email) do update set id = excluded.id, role = excluded.role,
       invited_by = excluded.invited_by, expires_at = excluded.expires_at, created_at = now()`,
    [sha256(token), workspace.id, email, role, user.id, INVITE_SECONDS],
  );
  await core.sendEmail("invite", email, {
    appName: core.appName,
    url: link(core, core.pages.acceptInvite, input.next ? { token, next: input.next } : { token }),
    email,
    name: null,
    workspace: workspace.name,
    invitedBy: user.name ?? shown?.email ?? user.email,
    role,
  });
}

export async function invites(core: Core, ctx: RequestContext, input: { workspaceId?: string } = {}): Promise<Invite[]> {
  const { workspace } = await resolve(core, ctx, input?.workspaceId, core.manageRole);
  const rows = await core.db.query<{ email: string; role: string; expires_at: string; created_at: string }>(
    `select email, role, expires_at, created_at from ${core.s}.invites
     where workspace_id = $1::uuid and expires_at > now() order by created_at`,
    [workspace.id],
  );
  return rows.map((row) => ({ email: row.email, role: row.role, expiresAt: new Date(row.expires_at), createdAt: new Date(row.created_at) }));
}

export async function revokeInvite(core: Core, ctx: RequestContext, input: { email: string; workspaceId?: string }) {
  assertSameOrigin(core, ctx);
  const { workspace } = await resolve(core, ctx, input?.workspaceId, core.manageRole, true);
  await core.db.query(`delete from ${core.s}.invites where workspace_id = $1::uuid and email = $2`, [
    workspace.id,
    normalizeEmail(String(input?.email ?? "")),
  ]);
  return { ok: true as const };
}

/** For the invite page before sign-in: what the invite is for. Does not use it up. */
export async function inviteInfo(core: Core, input: { token: string }) {
  guard(core);
  const [row] = await core.db.query<{ email: string; role: string; workspace: string; invited_by: string | null }>(
    `select i.email, i.role, w.name as workspace, coalesce(u.name, m.email, u.email) as invited_by
     from ${core.s}.invites i join ${core.s}.workspaces w on w.id = i.workspace_id
     left join ${core.s}.users u on u.id = i.invited_by
     left join ${core.s}.members m on m.user_id = u.id and m.workspace_id = w.id
     where i.id = $1 and i.expires_at > now()`,
    [sha256(String(input?.token ?? ""))],
  );
  if (!row) return { ok: false as const, error: "link_expired" as const };
  return { ok: true as const, email: row.email, role: row.role, workspace: row.workspace, invitedBy: row.invited_by };
}

/** The invite must be for a confirmed e-mail of the signed-in user. The workspace then shows that e-mail. */
export async function acceptInvite(core: Core, ctx: RequestContext, input: { token: string }) {
  guard(core);
  assertSameOrigin(core, ctx);
  const { user, session } = await requireSession(core, ctx, { browser: true });
  const result = await core.db.transaction(async (tx) => {
    const [row] = await tx.query<{ workspace_id: string; email: string; role: string; expired: boolean }>(
      `select workspace_id::text, email, role, expires_at < now() as expired from ${core.s}.invites where id = $1 for update`,
      [sha256(String(input?.token ?? ""))],
    );
    if (!row) throw new AuthException("invalid_token");
    if (row.expired) throw new AuthException("link_expired");
    const owned = user.emailVerified ? await ownsEmail(core, tx, user.id, row.email) : null;
    if (!owned) throw new AuthException("invite_email_mismatch");
    await tx.query(
      `insert into ${core.s}.members (workspace_id, user_id, role, email) values ($1::uuid, $2::uuid, $3, $4) on conflict do nothing`,
      [row.workspace_id, user.id, row.role, owned === "extra" ? row.email : null],
    );
    await tx.query(`delete from ${core.s}.invites where id = $1`, [sha256(String(input.token))]);
    await tx.query(`update ${core.s}.sessions set workspace_id = $2::uuid where id = $1`, [session.id, row.workspace_id]);
    return row.workspace_id;
  });
  session.workspaceId = result;
  const member = await membership(core, user.id, result);
  return { ok: true as const, workspace: member!.workspace, role: member!.role };
}

async function targetMember(core: Core, workspaceId: string, userId: unknown) {
  if (!isUuid(userId)) throw new AuthException("not_found");
  const [row] = await core.db.query<{ role: string }>(
    `select role from ${core.s}.members where workspace_id = $1::uuid and user_id = $2::uuid`,
    [workspaceId, userId],
  );
  if (!row) throw new AuthException("not_found");
  return { userId, role: row.role };
}

/** Owner role changes only through `transferOwnership`. Nobody can raise someone above themselves. */
export async function setRole(core: Core, ctx: RequestContext, input: { userId: string; role: string; workspaceId?: string }) {
  assertSameOrigin(core, ctx);
  const me = await resolve(core, ctx, input?.workspaceId, core.manageRole, true);
  const role = checkRole(core, input?.role);
  const target = await targetMember(core, me.workspace.id, input?.userId);
  if (role === core.roles[0] || target.role === core.roles[0]) throw new AuthException("forbidden");
  if (!atLeast(core, me.role, role) || !atLeast(core, me.role, target.role)) throw new AuthException("forbidden");
  await core.db.query(`update ${core.s}.members set role = $3 where workspace_id = $1::uuid and user_id = $2::uuid`, [
    me.workspace.id,
    target.userId,
    role,
  ]);
  return { ok: true as const };
}

export async function removeMember(core: Core, ctx: RequestContext, input: { userId: string; workspaceId?: string }) {
  assertSameOrigin(core, ctx);
  const me = await resolve(core, ctx, input?.workspaceId, core.manageRole, true);
  const target = await targetMember(core, me.workspace.id, input?.userId);
  if (target.role === core.roles[0] || !atLeast(core, me.role, target.role)) throw new AuthException("forbidden");
  await dropMember(core, me.workspace.id, target.userId);
  return { ok: true as const };
}

async function dropMember(core: Core, workspaceId: string, userId: string) {
  await core.db.transaction(async (tx) => {
    await tx.query(`delete from ${core.s}.members where workspace_id = $1::uuid and user_id = $2::uuid`, [workspaceId, userId]);
    await tx.query(`update ${core.s}.sessions set workspace_id = null where user_id = $1::uuid and workspace_id = $2::uuid`, [
      userId,
      workspaceId,
    ]);
    await tx.query(`delete from ${core.s}.api_tokens where user_id = $1::uuid and workspace_id = $2::uuid`, [userId, workspaceId]);
  });
}

export async function leave(core: Core, ctx: RequestContext, input: { workspaceId?: string } = {}) {
  assertSameOrigin(core, ctx);
  const me = await resolve(core, ctx, input?.workspaceId, undefined, true);
  if (me.role === core.roles[0]) throw new AuthException("owner_cannot_leave");
  await dropMember(core, me.workspace.id, me.user.id);
  return { ok: true as const };
}

/** The new owner must be a member. The old owner gets the second role. */
export async function transferOwnership(core: Core, ctx: RequestContext, input: { userId: string; workspaceId?: string }) {
  assertSameOrigin(core, ctx);
  const me = await resolve(core, ctx, input?.workspaceId, core.roles[0], true);
  const target = await targetMember(core, me.workspace.id, input?.userId);
  if (target.userId === me.user.id) return { ok: true as const };
  await core.db.transaction(async (tx) => {
    await tx.query(`update ${core.s}.members set role = $3 where workspace_id = $1::uuid and user_id = $2::uuid`, [
      me.workspace.id,
      target.userId,
      core.roles[0],
    ]);
    await tx.query(`update ${core.s}.members set role = $3 where workspace_id = $1::uuid and user_id = $2::uuid`, [
      me.workspace.id,
      me.user.id,
      core.roles[1] ?? core.roles[0],
    ]);
  });
  return { ok: true as const };
}
