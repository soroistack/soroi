import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { GitProvider } from "~/features/apps/apps";
import type { LoadedAppDeps } from "~/features/apps/server/app-deps";
import type { DbOrTx } from "~/platform/db";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod/v4";
import { App, GitConnection } from "~/features/apps/server/schema";
import { recordEvent } from "~/features/audit/server/service";
import { MANAGERS_ONLY } from "~/features/workspaces/member-access";
import { resolveWorkspace } from "~/features/workspaces/server/service";
import { canManageWorkspace } from "~/features/workspaces/workspaces";

// The connect flows leave Dokkr and come back. The state ties the return to the workspace and
// person who started it, and expires.
const STATE_TTL_MS = 15 * 60 * 1000;
// Without user verification, only an installation made this recently can be claimed.
const FRESH_INSTALLATION_MS = 60 * 60 * 1000;

const statePayload = z.object({
  w: z.uuid(),
  u: z.string().min(1),
  p: z.enum(["github", "gitlab"]),
  e: z.number(),
  n: z.string(),
});

export type ConnectState = z.infer<typeof statePayload>;

function sign(body: string, secret: string) {
  return createHmac("sha256", `git-connect:${secret}`)
    .update(body)
    .digest("base64url");
}

export function createConnectState(
  input: {
    workspaceId: string;
    userId: string;
    provider: GitProvider;
    now: Date;
  },
  secret: string,
) {
  const body = Buffer.from(
    JSON.stringify({
      w: input.workspaceId,
      u: input.userId,
      p: input.provider,
      e: input.now.getTime() + STATE_TTL_MS,
      n: randomBytes(8).toString("base64url"),
    }),
  ).toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

export function verifyConnectState(
  state: string | null,
  input: { secret: string; now: Date; provider: GitProvider; userId: string },
): ConnectState | null {
  if (!state) return null;
  const [body, mac] = state.split(".");
  if (!body || !mac) return null;
  const expected = Buffer.from(sign(body, input.secret));
  const received = Buffer.from(mac);
  if (
    expected.length !== received.length ||
    !timingSafeEqual(expected, received)
  ) {
    return null;
  }
  let parsed;
  try {
    parsed = statePayload.safeParse(
      JSON.parse(Buffer.from(body, "base64url").toString("utf8")),
    );
  } catch {
    return null;
  }
  if (!parsed.success) return null;
  const payload = parsed.data;
  if (payload.e < input.now.getTime()) return null;
  if (payload.p !== input.provider || payload.u !== input.userId) return null;
  return payload;
}

export type ConnectResult =
  | {
      ok: true;
      connectionId: string;
      workspaceId: string;
      accountLogin: string;
    }
  | { ok: false; reason: string };

async function mayConnect(db: DbOrTx, state: ConnectState) {
  const access = await resolveWorkspace(db, state.u, state.w);
  return access !== null && canManageWorkspace(access.role);
}

async function audit(
  db: DbOrTx,
  input: {
    workspaceId: string;
    userId: string;
    connectionId: string;
    accountLogin: string;
    provider: GitProvider;
    type: "git.connected" | "git.disconnected";
  },
) {
  await recordEvent(db, {
    workspaceId: input.workspaceId,
    actor: { type: "user", id: input.userId, label: null },
    type: input.type,
    subject: {
      type: "git_connection",
      id: input.connectionId,
      label: `${input.provider}:${input.accountLogin}`,
    },
    details: { provider: input.provider },
  });
}

// The GitHub App's setup URL. GitHub sends installation_id, setup_action, state and,
// with user authorization on, a code. An installation belongs to one workspace only.
export async function completeGithubInstall(
  db: DbOrTx,
  input: {
    installationId: string | null;
    state: string | null;
    code: string | null;
    userId: string;
    secret: string;
  },
  loaded: LoadedAppDeps,
): Promise<ConnectResult> {
  const github = loaded.git.github;
  if (!github)
    return {
      ok: false,
      reason: "GitHub is not set up on this Soroi Deploy server.",
    };
  const state = verifyConnectState(input.state, {
    secret: input.secret,
    now: loaded.now(),
    provider: "github",
    userId: input.userId,
  });
  if (!state) {
    return {
      ok: false,
      reason:
        "The link expired or belongs to another person. Start again from Soroi Deploy.",
    };
  }
  if (!(await mayConnect(db, state))) {
    return { ok: false, reason: MANAGERS_ONLY };
  }
  if (!input.installationId || !/^\d{1,20}$/.test(input.installationId)) {
    return { ok: false, reason: "GitHub sent no installation." };
  }
  let installation;
  try {
    installation = await github.getInstallation(input.installationId);
  } catch {
    return {
      ok: false,
      reason: "Soroi Deploy cannot see this GitHub installation.",
    };
  }
  if (loaded.git.githubVerifiesUser) {
    // Proves the person can see the installation, so nobody claims another account's ID.
    const userToken = input.code
      ? await github.exchangeUserCode(input.code).catch(() => null)
      : null;
    const visible = userToken
      ? await github.userInstallationIds(userToken).catch(() => [])
      : [];
    if (!visible.includes(installation.id)) {
      return {
        ok: false,
        reason: "GitHub did not confirm that you can manage this installation.",
      };
    }
  } else if (
    loaded.now().getTime() - installation.createdAt.getTime() >
    FRESH_INSTALLATION_MS
  ) {
    return {
      ok: false,
      reason:
        "This GitHub installation is older than an hour. Uninstall the app on GitHub and install it again from Soroi Deploy.",
    };
  }
  const [existing] = await db
    .select({ id: GitConnection.id, workspaceId: GitConnection.workspaceId })
    .from(GitConnection)
    .where(
      and(
        eq(GitConnection.provider, "github"),
        eq(GitConnection.externalId, installation.id),
      ),
    );
  if (existing) {
    return existing.workspaceId === state.w
      ? {
          ok: true,
          connectionId: existing.id,
          workspaceId: state.w,
          accountLogin: installation.accountLogin,
        }
      : {
          ok: false,
          reason: "This GitHub installation belongs to another workspace.",
        };
  }
  const [row] = await db
    .insert(GitConnection)
    .values({
      workspaceId: state.w,
      provider: "github",
      externalId: installation.id,
      accountLogin: installation.accountLogin,
      createdByUserId: input.userId,
    })
    .onConflictDoNothing()
    .returning({ id: GitConnection.id });
  if (!row)
    return {
      ok: false,
      reason: "This GitHub installation is already connected.",
    };
  await audit(db, {
    workspaceId: state.w,
    userId: input.userId,
    connectionId: row.id,
    accountLogin: installation.accountLogin,
    provider: "github",
    type: "git.connected",
  });
  return {
    ok: true,
    connectionId: row.id,
    workspaceId: state.w,
    accountLogin: installation.accountLogin,
  };
}

// The GitLab OAuth callback. Dokkr keeps only the refresh token, encrypted.
export async function completeGitlabOauth(
  db: DbOrTx,
  input: {
    code: string | null;
    state: string | null;
    userId: string;
    secret: string;
    redirectUri: string;
  },
  loaded: LoadedAppDeps,
): Promise<ConnectResult> {
  const gitlab = loaded.git.gitlab;
  if (!gitlab)
    return {
      ok: false,
      reason: "GitLab is not set up on this Soroi Deploy server.",
    };
  const state = verifyConnectState(input.state, {
    secret: input.secret,
    now: loaded.now(),
    provider: "gitlab",
    userId: input.userId,
  });
  if (!state) {
    return {
      ok: false,
      reason:
        "The link expired or belongs to another person. Start again from Soroi Deploy.",
    };
  }
  if (!(await mayConnect(db, state))) {
    return { ok: false, reason: MANAGERS_ONLY };
  }
  if (!input.code) return { ok: false, reason: "GitLab did not grant access." };
  let tokens;
  let gitlabUser;
  try {
    tokens = await gitlab.exchangeCode({
      code: input.code,
      redirectUri: input.redirectUri,
    });
    gitlabUser = await gitlab.currentUser(tokens.accessToken);
  } catch {
    return {
      ok: false,
      reason: "GitLab did not accept the sign-in. Try again.",
    };
  }
  const encryptedRefreshToken = loaded.box.encrypt(tokens.refreshToken);
  const [row] = await db
    .insert(GitConnection)
    .values({
      workspaceId: state.w,
      provider: "gitlab",
      externalId: gitlabUser.id,
      accountLogin: gitlabUser.username,
      encryptedRefreshToken,
      createdByUserId: input.userId,
    })
    .onConflictDoUpdate({
      target: [GitConnection.workspaceId, GitConnection.externalId],
      targetWhere: sql`${GitConnection.provider} = 'gitlab'`,
      set: { encryptedRefreshToken, accountLogin: gitlabUser.username },
    })
    .returning({ id: GitConnection.id });
  if (!row) throw new Error("Git connection insert returned no row.");
  await audit(db, {
    workspaceId: state.w,
    userId: input.userId,
    connectionId: row.id,
    accountLogin: gitlabUser.username,
    provider: "gitlab",
    type: "git.connected",
  });
  return {
    ok: true,
    connectionId: row.id,
    workspaceId: state.w,
    accountLogin: gitlabUser.username,
  };
}

// Removes a connection that no app uses. Apps must move to another connection first.
export async function disconnectGit(
  db: DbOrTx,
  input: { workspaceId: string; connectionId: string; userId: string },
) {
  const [inUse] = await db
    .select({ name: App.name })
    .from(App)
    .where(
      and(eq(App.gitConnectionId, input.connectionId), isNull(App.deletedAt)),
    )
    .limit(1);
  if (inUse) {
    return {
      ok: false as const,
      reason: `App "${inUse.name}" deploys through this connection. Delete the app first.`,
    };
  }
  const [row] = await db
    .delete(GitConnection)
    .where(
      and(
        eq(GitConnection.id, input.connectionId),
        eq(GitConnection.workspaceId, input.workspaceId),
      ),
    )
    .returning({
      id: GitConnection.id,
      provider: GitConnection.provider,
      accountLogin: GitConnection.accountLogin,
    });
  if (!row) return { ok: false as const, reason: "Git connection not found." };
  await audit(db, {
    workspaceId: input.workspaceId,
    userId: input.userId,
    connectionId: row.id,
    accountLogin: row.accountLogin,
    provider: row.provider,
    type: "git.disconnected",
  });
  return { ok: true as const };
}
