// Server functions for the Security page.
import type { OAuthProviderId } from "@soroi/auth";
import { createServerFn } from "@tanstack/react-start";
import { listConnections } from "~/features/mcp/server/connections";
import { auth, googleEnabled } from "~/platform/auth";

type Code = { code: string };

export const getSecurity = createServerFn().handler(async () => {
  const user = await auth.user();
  const [twoFactor, sessions, linked, tokens, agents] = await Promise.all([
    auth.twoFactor.status(),
    auth.sessions.list(),
    auth.account.linked(),
    auth.tokens.list(),
    user ? listConnections(user.id) : [],
  ]);
  return {
    tokens: tokens.map((token) => ({
      id: token.id,
      name: token.name,
      prefix: token.prefix,
      createdAt: token.createdAt,
      lastUsedAt: token.lastUsedAt,
      expiresAt: token.expiresAt,
    })),
    agents,
    hasPassword: linked.hasPassword,
    accounts: linked.accounts,
    googleEnabled,
    twoFactor,
    sessions: sessions.map((session) => ({
      id: session.id,
      method: session.method,
      ip: session.ip,
      userAgent: session.userAgent,
      createdAt: session.createdAt,
      lastSeenAt: session.lastSeenAt,
      current: session.current,
    })),
    now: new Date(),
  };
});

export const revokeSession = createServerFn({ method: "POST" })
  .validator((data: { id: string }) => data)
  .handler(({ data }) => auth.sessions.revoke(data));

// Signs out every other session of the user.
export const changePassword = createServerFn({ method: "POST" })
  .validator((data: { current?: string; next: string }) => data)
  .handler(({ data }) => auth.account.changePassword(data));

export const unlinkProvider = createServerFn({ method: "POST" })
  .validator((data: { password?: string; provider: OAuthProviderId }) => data)
  .handler(({ data }) => auth.account.unlink(data));

export const revokeToken = createServerFn({ method: "POST" })
  .validator((data: { id: string }) => data)
  .handler(({ data }) => auth.tokens.revoke(data));

export const revokeOtherSessions = createServerFn({ method: "POST" }).handler(
  async () => {
    const result = await auth.sessions.revokeOthers();
    if (!result.ok) return result;
    for (const token of await auth.tokens.list()) {
      await auth.tokens.revoke({ id: token.id });
    }
    return result;
  },
);

export const startAuthenticatorMove = createServerFn({ method: "POST" })
  .validator((data: Code) => data)
  .handler(({ data }) => auth.twoFactor.startMove({ code: data.code }));

export const finishAuthenticatorMove = createServerFn({ method: "POST" })
  .validator((data: Code) => data)
  .handler(({ data }) => auth.twoFactor.finishMove({ code: data.code }));

export const regenerateRecoveryCodes = createServerFn({ method: "POST" })
  .validator((data: Code) => data)
  .handler(({ data }) =>
    auth.twoFactor.regenerateRecoveryCodes({ code: data.code }),
  );
