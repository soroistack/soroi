import { createServerFn } from "@tanstack/react-start";
import { TIMER_SCOPE } from "~/features/timer-api/timer-scope";
import { auth } from "~/platform/auth";

// Makes an API token for the desktop app, bound to the current workspace.
// Needs a sign-in in the last 15 minutes, or the password. Else it returns reauth_required.
export const connectDesktop = createServerFn({ method: "POST" })
  .validator((data: { password?: string }) => data)
  .handler(async ({ data }) => {
    const current = await auth.workspaces.current();
    if (!current) return { ok: false as const, error: "forbidden" as const };
    const result = await auth.tokens.create({
      name: "Time desktop",
      workspaceId: current.workspace.id,
      scopes: [TIMER_SCOPE],
      expiresInDays: 365,
      password: data.password,
    });
    if (!result.ok) return result;
    return {
      ok: true as const,
      token: result.token,
      workspace: current.workspace.name,
    };
  });
