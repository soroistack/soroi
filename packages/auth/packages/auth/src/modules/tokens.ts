import { type Core, type RequestContext, type SessionWithUser, assertSameOrigin, limit } from "../core.js";
import { randomToken, sha256 } from "../crypto.js";
import { AuthException } from "../errors.js";
import { requireRecent, requireSession, toUser, userColumns } from "../sessions.js";

export type ApiToken = {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  workspaceId: string | null;
  createdAt: Date;
  lastUsedAt: Date | null;
  expiresAt: Date | null;
};

type TokenRow = {
  id: string;
  name: string;
  prefix: string;
  scopes: string;
  workspace_id: string | null;
  created_at: string;
  last_used_at: string | null;
  expires_at: string | null;
};

// The public id is a short hash prefix. The full hash stays internal, so it never reaches the browser.
const publicId = (hash: string) => hash.slice(0, 16);

const toToken = (row: TokenRow): ApiToken => ({
  id: publicId(row.id),
  name: row.name,
  prefix: row.prefix,
  scopes: row.scopes ? row.scopes.split(" ") : [],
  workspaceId: row.workspace_id,
  createdAt: new Date(row.created_at),
  lastUsedAt: row.last_used_at ? new Date(row.last_used_at) : null,
  expiresAt: row.expires_at ? new Date(row.expires_at) : null,
});

function guard(core: Core) {
  if (!core.modules.tokens) throw new AuthException("method_disabled");
}

/** Returns the token once. Only its hash is stored. */
export async function create(
  core: Core,
  ctx: RequestContext,
  input: { name: string; scopes?: string[]; expiresInDays?: number; workspaceId?: string; password?: string },
) {
  guard(core);
  assertSameOrigin(core, ctx);
  const current = await requireSession(core, ctx, { browser: true });
  const { user } = current;
  // A token outlives sessions, so making one needs a recent sign-in.
  await requireRecent(core, current, input?.password);
  if (typeof input?.name !== "string" || !input.name.trim() || input.name.length > 100) throw new AuthException("invalid_input");
  const scopes = input.scopes ?? [];
  if (!Array.isArray(scopes) || scopes.some((scope) => typeof scope !== "string" || !/^[\w:.-]{1,64}$/.test(scope))) {
    throw new AuthException("invalid_input");
  }
  const days = input.expiresInDays;
  if (days !== undefined && (!Number.isInteger(days) || days < 1 || days > 3650)) throw new AuthException("invalid_input");
  const workspaceId = input.workspaceId ?? null;
  if (workspaceId) {
    const [member] = await core.db.query(
      `select 1 from ${core.s}.members where workspace_id = $1::uuid and user_id = $2::uuid`,
      [workspaceId, user.id],
    );
    if (!member) throw new AuthException("not_found");
  }
  await limit(core, `token-create:${user.id}`, 20, 3600);
  const token = `${core.tokenPrefix}_${randomToken(32)}`;
  const [row] = await core.db.query<TokenRow>(
    `insert into ${core.s}.api_tokens (id, user_id, workspace_id, name, prefix, scopes, expires_at)
     values ($1, $2::uuid, $3::uuid, $4, $5, $6, case when $7::int is null then null else now() + make_interval(days => $7::int) end)
     returning id, name, prefix, scopes, workspace_id::text, created_at, last_used_at, expires_at`,
    [sha256(token), user.id, workspaceId, input.name.trim(), token.slice(0, core.tokenPrefix.length + 7), scopes.join(" "), days ?? null],
  );
  const tokenName = input.name.trim();
  core.background(() => core.sendEmail("tokenCreated", user.email, { appName: core.appName, email: user.email, name: user.name, tokenName }));
  return { ok: true as const, token, apiToken: toToken(row!) };
}

export async function list(core: Core, ctx: RequestContext): Promise<ApiToken[]> {
  guard(core);
  const { user } = await requireSession(core, ctx, { browser: true });
  const rows = await core.db.query<TokenRow>(
    `select id, name, prefix, scopes, workspace_id::text, created_at, last_used_at, expires_at
     from ${core.s}.api_tokens where user_id = $1::uuid order by created_at desc`,
    [user.id],
  );
  return rows.map(toToken);
}

export async function revoke(core: Core, ctx: RequestContext, input: { id: string }) {
  guard(core);
  assertSameOrigin(core, ctx);
  const { user } = await requireSession(core, ctx, { browser: true });
  if (typeof input?.id !== "string" || !/^[0-9a-f]{16}$/.test(input.id)) throw new AuthException("not_found");
  const rows = await core.db.query(
    `delete from ${core.s}.api_tokens where user_id = $1::uuid and left(id, 16) = $2 returning 1`,
    [user.id, input.id],
  );
  if (!rows.length) throw new AuthException("not_found");
  return { ok: true as const };
}

function bearerToken(ctx: RequestContext): string | null {
  const header = ctx.request.headers.get("authorization");
  return header?.startsWith("Bearer ") ? header.slice(7).trim() : null;
}

/** Ends the token that the request carries. Other tokens and sessions stay. A token that is already gone counts as ended. */
export async function revokePresented(core: Core, ctx: RequestContext): Promise<void> {
  assertSameOrigin(core, ctx);
  const token = bearerToken(ctx);
  if (!token) throw new AuthException("not_signed_in");
  await core.db.query(`delete from ${core.s}.api_tokens where id = $1`, [sha256(token)]);
}

/** Resolves `Authorization: Bearer <token>`. Registered on the core when the module is on. */
export async function bearer(core: Core, ctx: RequestContext): Promise<SessionWithUser | null> {
  const token = bearerToken(ctx);
  if (!token) return null;
  if (!token.startsWith(`${core.tokenPrefix}_`) || token.length > 200) return null;
  const id = sha256(token);
  const [row] = await core.db.query(
    `select t.id as t_id, t.scopes as t_scopes, t.workspace_id::text as t_workspace_id, t.created_at as t_created_at,
       t.last_used_at as t_last_used_at, t.expires_at as t_expires_at, ${userColumns("u")}
     from ${core.s}.api_tokens t join ${core.s}.users u on u.id = t.user_id
     where t.id = $1 and (t.expires_at is null or t.expires_at > now())`,
    [id],
  );
  if (!row) return null;
  const lastUsed = row.t_last_used_at ? new Date(row.t_last_used_at as string).getTime() : 0;
  if (Date.now() - lastUsed > 60_000) {
    await core.db.query(`update ${core.s}.api_tokens set last_used_at = now() where id = $1`, [id]);
  }
  const user = toUser(row);
  return {
    user,
    tokenScopes: row.t_scopes ? String(row.t_scopes).split(" ") : [],
    session: {
      id: publicId(id),
      userId: user.id,
      method: "token",
      workspaceId: (row.t_workspace_id as string | null) ?? null,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      createdAt: new Date(row.t_created_at as string),
      lastSeenAt: new Date(),
      expiresAt: row.t_expires_at ? new Date(row.t_expires_at as string) : new Date(8.64e15),
      providerEmail: null,
    },
  };
}
