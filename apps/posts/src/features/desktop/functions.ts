import { createServerFn } from "@tanstack/react-start";
import { isChallenge } from "~/features/desktop/challenge";
import { putGrant } from "~/features/desktop/grants";
import { SOCIAL_SCOPE } from "~/features/social-api/social-scope";
import { auth } from "~/platform/auth";

export const connectDesktop = createServerFn({ method: "POST" })
  .validator((data: { challenge?: string }) => data)
  .handler(async ({ data }) => {
    const { challenge } = data;
    const current = await auth.workspaces.current();
    const user = await auth.user();
    if (
      !current ||
      !user ||
      (challenge !== undefined && !isChallenge(challenge))
    ) {
      return { ok: false as const, error: "forbidden" as const };
    }
    const result = await auth.tokens.create({
      name: "Posts desktop",
      workspaceId: current.workspace.id,
      scopes: [SOCIAL_SCOPE],
      expiresInDays: 365,
    });
    if (!result.ok) return result;
    const grant = {
      token: result.token,
      email: user.email,
      workspace: current.workspace.name,
    };
    return {
      ok: true as const,
      answer: challenge ? { code: putGrant(grant, challenge) } : grant,
    };
  });
