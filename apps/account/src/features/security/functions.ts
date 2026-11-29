// Server functions for the Security page.
import { createServerFn } from "@tanstack/react-start";
import { auth } from "~/platform/auth";

type Code = { code: string };

export const getSecurity = createServerFn().handler(async () => {
  const [twoFactor, sessions] = await Promise.all([
    auth.twoFactor.status(),
    auth.sessions.list(),
  ]);
  return {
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

export const revokeOtherSessions = createServerFn({ method: "POST" }).handler(
  () => auth.sessions.revokeOthers(),
);

// Needs a sign-in in the last 15 minutes, or the password. Else it returns reauth_required.
export const startTwoFactorSetup = createServerFn({ method: "POST" })
  .validator((data: { password?: string }) => data)
  .handler(({ data }) => auth.twoFactor.setup({ password: data.password }));

// Signs out the user's other sessions.
export const enableTwoFactor = createServerFn({ method: "POST" })
  .validator((data: Code) => data)
  .handler(({ data }) => auth.twoFactor.enable({ code: data.code }));

export const disableTwoFactor = createServerFn({ method: "POST" })
  .validator((data: Code) => data)
  .handler(({ data }) => auth.twoFactor.disable({ code: data.code }));

export const regenerateRecoveryCodes = createServerFn({ method: "POST" })
  .validator((data: Code) => data)
  .handler(({ data }) =>
    auth.twoFactor.regenerateRecoveryCodes({ code: data.code }),
  );
