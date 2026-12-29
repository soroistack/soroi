import { createServerFn } from "@tanstack/react-start";
import { SOCIAL_SCOPE } from "~/features/social-api/social-scope";
import { auth } from "~/platform/auth";

// Makes an API token for the desktop app, bound to the current workspace.
// Needs a sign-in in the last 15 minutes. Else it returns reauth_required, and the page sends
// the person to Account's /reauth.
export const connectDesktop = createServerFn({ method: "POST" }).handler(
  async () => {
    const current = await auth.workspaces.current();
    if (!current) return { ok: false as const, error: "forbidden" as const };
    const result = await auth.tokens.create({
      name: "Posts desktop",
      workspaceId: current.workspace.id,
      scopes: [SOCIAL_SCOPE],
      expiresInDays: 365,
    });
    if (!result.ok) return result;
    return {
      ok: true as const,
      token: result.token,
      workspace: current.workspace.name,
    };
  },
);
