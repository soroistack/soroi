import * as account from "./account.js";
import {
  type Core,
  type RequestContext,
  type SessionWithUser,
  assertSameOrigin,
  createContext,
  createCore,
  link,
  normalizeEmail,
  pageUrl,
  safeNext,
  signInLink,
  serializeCookie,
  validEmail,
} from "./core.js";
import { type Db } from "./db.js";
import { type AuthError, AuthConfigError, AuthException, type Fail, fail } from "./errors.js";
import { appliedMigration, latestMigration, migrate } from "./migrations.js";
import * as twoFactor from "./modules/two-factor.js";
import * as tokens from "./modules/tokens.js";
import * as workspaces from "./modules/workspaces.js";
import { redirectUri } from "./oauth/flow.js";
import * as password from "./password.js";
import { assertHashRuntime, hashPassword, hashRuntime } from "./password-hash.js";
import { devLoginAllowed, handle } from "./routes.js";
import * as sessions from "./sessions.js";
import type { AuthConfig, Session, User } from "./types.js";

export { allowlist, github, google, password } from "./methods.js";
export { bunSql, pg, postgresJs, type Db, type Row } from "./db.js";
export { consoleEmail, defaultTemplates, resend, securityTexts } from "./email.js";
export { RECENT_MS } from "./sessions.js";
export { AuthConfigError, AuthException, authErrors, isAuthError, messages, type AuthError, type Fail, type Ok, type Result } from "./errors.js";
export type * from "./types.js";
export {
  createOAuthServer,
  oauthServerTables,
  redirectUriProblem,
  type OAuthServer,
  type OAuthServerConfig,
  type PendingConsent,
  type RedirectTarget,
} from "./modules/oauth-server.js";
export type { ApiToken } from "./modules/tokens.js";
export type { Invite, Member, Membership, Workspace } from "./modules/workspaces.js";

/** Marks objects made by `createAuth`. Used by `@soroi/auth/testing` and the CLI. */
export const CORE = Symbol.for("@soroi/auth/core");

type Fn = (core: Core, ctx: RequestContext, input: any) => Promise<any>;
type Change<F extends Fn> = undefined extends Parameters<F>[2]
  ? (input?: Parameters<F>[2]) => Promise<Awaited<ReturnType<F>> | Fail<AuthError>>
  : (input: Parameters<F>[2]) => Promise<Awaited<ReturnType<F>> | Fail<AuthError>>;
type Read<F extends (core: Core, ctx: RequestContext, input?: any) => Promise<any>> = (
  input?: Parameters<F>[2],
) => ReturnType<F>;

type RoleOf<C> = C extends { workspaces: { roles: infer R extends readonly string[] } } ? R[number] : string;

type WorkspacesApi<Role extends string> = {
  /** The session's active workspace, or null. Throws `not_signed_in`. */
  current(): Promise<{ workspace: workspaces.Workspace; role: Role } | null>;
  list(): Promise<{ workspace: workspaces.Workspace; role: Role }[]>;
  /** Redirects to the sign-in page when signed out. Throws `AuthException("forbidden")` below `role`. */
  requireMember(options?: { role?: Role; workspaceId?: string; next?: string }): Promise<{
    user: User;
    session: Session;
    workspace: workspaces.Workspace;
    role: Role;
  }>;
  create: Change<typeof workspaces.create>;
  switch: Change<typeof workspaces.switchTo>;
  rename: Change<typeof workspaces.rename>;
  delete: Change<typeof workspaces.remove>;
  members(input?: { workspaceId?: string }): Promise<(Omit<workspaces.Member, "role"> & { role: Role })[]>;
  invite(input: { email: string; role: Role; workspaceId?: string }): Promise<{ ok: true } | Fail<AuthError>>;
  invites(input?: { workspaceId?: string }): Promise<(Omit<workspaces.Invite, "role"> & { role: Role })[]>;
  /** Picks which confirmed e-mail the members of the workspace see. Null follows the main one. */
  setEmail: Change<typeof workspaces.setEmail>;
  revokeInvite: Change<typeof workspaces.revokeInvite>;
  /** Works signed out, for the invite page. Does not use the invite up. */
  inviteInfo(input: { token: string }): ReturnType<typeof workspaces.inviteInfo>;
  acceptInvite: Change<typeof workspaces.acceptInvite>;
  setRole(input: { userId: string; role: Role; workspaceId?: string }): Promise<{ ok: true } | Fail<AuthError>>;
  removeMember: Change<typeof workspaces.removeMember>;
  leave: Change<typeof workspaces.leave>;
  transferOwnership: Change<typeof workspaces.transferOwnership>;
};

type BaseApi = {
  /** The signed-in user, or null. Also accepts API tokens when `tokens` is on. */
  user(): Promise<User | null>;
  /** `reauthAt` is the last sign-in or re-authentication of a browser session. Compare it with `RECENT_MS`. */
  session(): Promise<{ user: User; session: Session; scopes?: string[]; reauthAt?: Date } | null>;
  /**
   * Redirects to `pages.signIn?next=<current page>` when signed out (throws `not_signed_in` without an adapter).
   * Pass `next` where the framework cannot tell the page, e.g. in Next.js server components.
   */
  requireUser(options?: { next?: string }): Promise<User>;
  signOut(): Promise<{ ok: true } | Fail<AuthError>>;
  password: {
    signUp: Change<typeof password.signUp>;
    signIn: Change<typeof password.signIn>;
    requestReset: Change<typeof password.requestReset>;
    reset: Change<typeof password.resetPassword>;
    resendVerification: Change<typeof password.resendVerification>;
  };
  account: {
    /** Confirms the password, or a code with two-factor on; sensitive changes then work for 15 minutes. Others sign in again. */
    reauthenticate: Change<typeof account.reauthenticate>;
    changePassword: Change<typeof account.changePassword>;
    changeEmail: Change<typeof account.changeEmail>;
    /** `{ main, extra, pending }`. An extra e-mail signs in with the password and accepts invites. */
    emails: Read<typeof account.emails>;
    addEmail: Change<typeof account.addEmail>;
    makeMainEmail: Change<typeof account.makeMainEmail>;
    removeEmail: Change<typeof account.removeEmail>;
    linked: Read<typeof account.linkedAccounts>;
    unlink: Change<typeof account.unlink>;
    delete: Change<typeof account.deleteAccount>;
  };
  sessions: {
    list(): ReturnType<typeof sessions.listSessions>;
    revoke(input: { id: string }): Promise<{ ok: true } | Fail<AuthError>>;
    revokeOthers(): Promise<{ ok: true } | Fail<AuthError>>;
  };
};

type ModuleApis<C> = (C extends { twoFactor: true | object }
  ? {
      twoFactor: {
        status: Read<typeof twoFactor.status>;
        setup: Change<typeof twoFactor.setup>;
        enable: Change<typeof twoFactor.enable>;
        disable: Change<typeof twoFactor.disable>;
        regenerateRecoveryCodes: Change<typeof twoFactor.regenerateRecoveryCodes>;
        /** The second sign-in step. */
        startMove: Change<typeof twoFactor.startMove>;
        finishMove: Change<typeof twoFactor.finishMove>;
        startEnrolment: Change<typeof twoFactor.startEnrolment>;
        finishEnrolment: Change<typeof twoFactor.finishEnrolment>;
        verify: Change<typeof twoFactor.verify>;
      };
    }
  : {}) &
  (C extends { workspaces: object } ? { workspaces: WorkspacesApi<RoleOf<C>> } : {}) &
  (C extends { tokens: true | object }
    ? {
        tokens: {
          create: Change<typeof tokens.create>;
          list(): ReturnType<typeof tokens.list>;
          revoke: Change<typeof tokens.revoke>;
        };
      }
    : {});

export type RequestApi<C extends AuthConfig = AuthConfig> = BaseApi & ModuleApis<C>;

export type DoctorCheck = { level: "ok" | "warn" | "error"; message: string };

export type Auth<C extends AuthConfig = AuthConfig> = RequestApi<C> & {
  /** Handles `<basePath>/*`. Mount it on a catch-all route. */
  handler(request: Request): Promise<Response>;
  /** `{ GET, POST }` for TanStack Start server routes and similar. */
  routes: { GET: (ctx: { request: Request }) => Promise<Response>; POST: (ctx: { request: Request }) => Promise<Response> };
  /** The same API bound to one request, for frameworks without an adapter. Cookies land in `headers`. */
  withRequest(request: Request): RequestApi<C> & { headers: Headers };
  /** Server-side user management, for scripts and admin tools. No request needed. */
  users: {
    create(input: { email: string; password?: string; name?: string; emailVerified?: boolean }): Promise<User>;
    get(id: string): Promise<User | null>;
    byEmail(email: string): Promise<User | null>;
    /** Also ends every session, API token and pending e-mail change of the user. */
    setPassword(id: string, password: string): Promise<void>;
    delete(id: string): Promise<void>;
  };
  /** Server-side workspace invites, for apps that act for a member without a browser session. No request needed. */
  invites: {
    /** `invitedBy` must be a member with the manage role. The caller checks that the request comes from that member. */
    send(input: { workspaceId: string; invitedBy: string; email: string; role: string; next?: string }): Promise<{ ok: true } | Fail<AuthError>>;
  };
  migrate(): Promise<number[]>;
  doctor(): Promise<DoctorCheck[]>;
  /** Waits for e-mails and other work sent to the background. For tests and graceful shutdown. */
  settled(): Promise<void>;
  readonly [CORE]: Core;
};

type GetCtx = () => Promise<RequestContext>;

/** Runs one call on the request context, then waits for the cookie writes the call made. */
async function withCtx<T>(getCtx: GetCtx, fn: (ctx: RequestContext) => Promise<T>): Promise<T> {
  const ctx = await getCtx();
  try {
    return await fn(ctx);
  } finally {
    await ctx.flush();
  }
}

/** Checks the origin and turns thrown `AuthException`s into `{ ok: false, error }` results. */
const change =
  (core: Core, getCtx: GetCtx, fn: Fn) =>
  async (input?: unknown) => {
    try {
      return await withCtx(getCtx, async (ctx) => {
        assertSameOrigin(core, ctx);
        return fn(core, ctx, input);
      });
    } catch (error) {
      if (error instanceof AuthException) return fail(error.code);
      throw error;
    }
  };

const read =
  (core: Core, getCtx: GetCtx, fn: Fn) =>
  (input?: unknown) =>
    withCtx(getCtx, (ctx) => fn(core, ctx, input));

function publicSession(current: SessionWithUser | null) {
  if (!current) return null;
  return { user: current.user, session: current.session, ...(current.tokenScopes ? { scopes: current.tokenScopes } : {}), ...(current.reauthAt ? { reauthAt: current.reauthAt } : {}) };
}

function buildApi(core: Core, getCtx: GetCtx, redirect: (to: string) => never): RequestApi {
  const signInRedirect = (ctx: RequestContext, given?: string): never => {
    const next = given ? safeNext(core, given, "") || null : pageUrl(core, ctx);
    return redirect(signInLink(core, next ? { next } : {}));
  };
  const api: Record<string, unknown> = {
    user: () => withCtx(getCtx, async (ctx) => (await sessions.readSession(core, ctx))?.user ?? null),
    session: () => withCtx(getCtx, async (ctx) => publicSession(await sessions.readSession(core, ctx))),
    requireUser: (options?: { next?: string }) =>
      withCtx(getCtx, async (ctx) => (await sessions.readSession(core, ctx))?.user ?? signInRedirect(ctx, options?.next)),
    signOut: change(core, getCtx, async (c, ctx) => {
      await sessions.signOut(c, ctx);
      return { ok: true as const };
    }),
    password: {
      signUp: change(core, getCtx, password.signUp),
      signIn: change(core, getCtx, password.signIn),
      requestReset: change(core, getCtx, password.requestReset),
      reset: change(core, getCtx, password.resetPassword),
      resendVerification: change(core, getCtx, password.resendVerification),
    },
    account: {
      reauthenticate: change(core, getCtx, account.reauthenticate),
      changePassword: change(core, getCtx, account.changePassword),
      changeEmail: change(core, getCtx, account.changeEmail),
      emails: read(core, getCtx, account.emails),
      addEmail: change(core, getCtx, account.addEmail),
      makeMainEmail: change(core, getCtx, account.makeMainEmail),
      removeEmail: change(core, getCtx, account.removeEmail),
      linked: read(core, getCtx, account.linkedAccounts),
      unlink: change(core, getCtx, account.unlink),
      delete: change(core, getCtx, account.deleteAccount),
    },
    sessions: {
      list: read(core, getCtx, (c, ctx) => sessions.listSessions(c, ctx)),
      revoke: change(core, getCtx, async (c, ctx, input: { id: string }) => {
        const { user } = await sessions.requireSession(c, ctx, { browser: true });
        await c.db.query(`delete from ${c.s}.sessions where user_id = $1::uuid and id = $2`, [user.id, String(input?.id ?? "")]);
        return { ok: true as const };
      }),
      revokeOthers: change(core, getCtx, async (c, ctx) => {
        const { user, session } = await sessions.requireSession(c, ctx, { browser: true });
        await sessions.deleteUserSessions(c, c.db, user.id, session.id);
        return { ok: true as const };
      }),
    },
  };
  if (core.modules.twoFactor) {
    api.twoFactor = {
      status: read(core, getCtx, twoFactor.status),
      setup: change(core, getCtx, twoFactor.setup),
      enable: change(core, getCtx, twoFactor.enable),
      disable: change(core, getCtx, twoFactor.disable),
      regenerateRecoveryCodes: change(core, getCtx, twoFactor.regenerateRecoveryCodes),
      startMove: change(core, getCtx, twoFactor.startMove),
      finishMove: change(core, getCtx, twoFactor.finishMove),
      startEnrolment: change(core, getCtx, twoFactor.startEnrolment),
      finishEnrolment: change(core, getCtx, twoFactor.finishEnrolment),
      verify: change(core, getCtx, twoFactor.verify),
    };
  }
  if (core.modules.workspaces) {
    api.workspaces = {
      current: read(core, getCtx, workspaces.current),
      list: read(core, getCtx, workspaces.list),
      requireMember: (options?: { role?: string; workspaceId?: string; next?: string }) =>
        withCtx(getCtx, async (ctx) => {
          if (!(await sessions.readSession(core, ctx))) return signInRedirect(ctx, options?.next);
          return workspaces.requireMember(core, ctx, options);
        }),
      create: change(core, getCtx, workspaces.create),
      switch: change(core, getCtx, workspaces.switchTo),
      rename: change(core, getCtx, workspaces.rename),
      delete: change(core, getCtx, workspaces.remove),
      members: read(core, getCtx, workspaces.members),
      setEmail: change(core, getCtx, workspaces.setEmail),
      invite: change(core, getCtx, workspaces.invite),
      invites: read(core, getCtx, workspaces.invites),
      revokeInvite: change(core, getCtx, workspaces.revokeInvite),
      inviteInfo: (input: { token: string }) => workspaces.inviteInfo(core, input),
      acceptInvite: change(core, getCtx, workspaces.acceptInvite),
      setRole: change(core, getCtx, workspaces.setRole),
      removeMember: change(core, getCtx, workspaces.removeMember),
      leave: change(core, getCtx, workspaces.leave),
      transferOwnership: change(core, getCtx, workspaces.transferOwnership),
    };
  }
  if (core.modules.tokens) {
    api.tokens = {
      create: change(core, getCtx, tokens.create),
      list: read(core, getCtx, (c, ctx) => tokens.list(c, ctx)),
      revoke: change(core, getCtx, tokens.revoke),
    };
  }
  return api as RequestApi;
}

async function doctor(core: Core): Promise<DoctorCheck[]> {
  const checks: DoctorCheck[] = [];
  const add = (level: DoctorCheck["level"], message: string) => checks.push({ level, message });
  const production = process.env.NODE_ENV === "production";
  const local = ["localhost", "127.0.0.1"].includes(core.url.hostname) || /\.(localhost|test)$/.test(core.url.hostname);

  add("ok", `url ${core.origin}, routes under ${core.basePath}/*`);
  if (!core.secure && !local) add("error", "`url` must use https on a public host. Cookies are not Secure otherwise.");
  if (core.password) {
    add(hashRuntime ? "ok" : "error", hashRuntime ? `argon2id from ${hashRuntime === "bun" ? "Bun" : "Node"}` : `password hashing needs Bun or Node 24.7+, this is Node ${process.versions.node}`);
  }
  for (const method of core.config.methods) {
    if (method.kind !== "oauth") continue;
    if (!core.oauth.has(method.id)) {
      add("warn", `${method.id}: client ID or secret is missing, so the method is off`);
    } else {
      add("ok", `${method.id}: add this redirect URI in the provider console: ${redirectUri(core, method.id)}`);
    }
  }
  if (core.password && !core.password.verifyEmail && (core.oauth.size > 0 || typeof core.config.access === "function")) {
    add(
      "warn",
      "verifyEmail is off. Anyone can sign up as any e-mail, so an allowlist by domain is not safe, and an OAuth login by the real owner takes over such accounts.",
    );
  }
  if (!core.emailEnabled) {
    add(core.config.email === false ? "ok" : "warn", "e-mail is off: sign-up with verification, password reset, e-mail change and invites answer email_unavailable.");
  } else if (!core.config.email) {
    add("warn", "no `email` set. E-mails print to the console outside production, and are off in production.");
  }
  if (core.config.devLogin) {
    add(devLoginAllowed(core) ? "warn" : "ok", devLoginAllowed(core) ? `dev login is on: ${core.basePath}/dev signs in as ${core.config.devLogin}` : "dev login is set but off here (production or public host)");
  }
  try {
    const applied = await appliedMigration(core.db, core.s);
    add(applied >= latestMigration ? "ok" : "warn", `database reachable, migration ${applied}/${latestMigration}${core.config.migrate === "manual" && applied < latestMigration ? " — run `soroi-auth migrate`" : ""}`);
  } catch (error) {
    add("error", `database: ${(error as Error).message}`);
  }
  return checks;
}

export function createAuth<const C extends AuthConfig>(config: C): Auth<C> {
  const core = createCore(config);
  if (core.password) assertHashRuntime();
  if (core.modules.tokens) core.bearer = tokens.bearer;
  const adapter = config.framework;
  const contexts = new WeakMap<Request, RequestContext>();

  const adapterContext = async (): Promise<RequestContext> => {
    if (!adapter) {
      throw new AuthConfigError(
        "no `framework` set. Use `framework: tanstackStart()` or `framework: nextjs()`, or call `auth.withRequest(request)`.",
      );
    }
    const request = await adapter.getRequest();
    let ctx = contexts.get(request);
    if (!ctx) {
      ctx = createContext(core, request, (name, value, options) => adapter.setCookie(name, value, options), adapter.getIP);
      contexts.set(request, ctx);
    }
    return ctx;
  };
  const adapterRedirect = (to: string): never => {
    if (adapter) adapter.redirect(to);
    throw new AuthException("not_signed_in");
  };

  const handler = (request: Request) => handle(core, request);
  const users: Auth["users"] = {
    async create(input) {
      const email = normalizeEmail(input.email);
      if (!validEmail(email)) throw new AuthException("invalid_email");
      const passwordHash = input.password ? await hashPassword(password.checkPassword(core, input.password)) : null;
      return sessions.insertUser(core, { email, name: input.name ?? null, passwordHash, verified: input.emailVerified ?? true });
    },
    get: async (id) => strip(await sessions.getUser(core, core.db, "id", id)),
    byEmail: async (email) => strip(await sessions.getUser(core, core.db, "email", normalizeEmail(email))),
    async setPassword(id, value) {
      const hash = await hashPassword(password.checkPassword(core, value));
      await core.db.transaction(async (tx) => {
        await tx.query(`update ${core.s}.users set password_hash = $2, updated_at = now() where id = $1::uuid`, [id, hash]);
        await sessions.revokeAccess(core, tx, id);
      });
    },
    async delete(id) {
      await core.db.transaction(async (tx) => {
        await sessions.revokeAccess(core, tx, id);
        await tx.query(`delete from ${core.s}.users where id = $1::uuid`, [id]);
      });
    },
  };

  const auth = {
    ...buildApi(core, adapterContext, adapterRedirect),
    handler,
    routes: { GET: ({ request }: { request: Request }) => handler(request), POST: ({ request }: { request: Request }) => handler(request) },
    withRequest(request: Request) {
      const headers = new Headers();
      const ctx = createContext(core, request, (name, value, options) => headers.append("set-cookie", serializeCookie(name, value, options)));
      const api = buildApi(core, async () => ctx, () => {
        throw new AuthException("not_signed_in");
      });
      return { ...api, headers };
    },
    users,
    invites: {
      async send(input: Parameters<typeof workspaces.inviteAs>[1]) {
        try {
          return await workspaces.inviteAs(core, input);
        } catch (error) {
          if (error instanceof AuthException) return fail(error.code);
          throw error;
        }
      },
    },
    migrate: () => migrate(core.db as Db, core.s),
    doctor: () => doctor(core),
    settled: () => core.settled(),
    [CORE]: core,
  };
  return auth as unknown as Auth<C>;
}

function strip(user: (User & { passwordHash: string | null }) | null): User | null {
  if (!user) return null;
  const { passwordHash: _, ...rest } = user;
  return rest;
}
