import { createServerFn } from "@tanstack/react-start";
import { SOCIAL_SCOPE } from "~/features/social-api/social-scope";
import { auth } from "~/platform/auth";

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
