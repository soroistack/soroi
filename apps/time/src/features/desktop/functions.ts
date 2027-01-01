import { createServerFn } from "@tanstack/react-start";
import { isChallenge } from "~/features/mobile/challenge";
import { putGrant } from "~/features/mobile/grants";
import { TIMER_SCOPE } from "~/features/timer-api/timer-scope";
import { auth } from "~/platform/auth";

// Makes an API token for the desktop app, bound to the current workspace.
// Needs a sign-in in the last 15 minutes. Else it returns reauth_required, and the page sends
// the person to Account's /reauth.
// An app with a PKCE challenge gets a one-time code. An old version sends no challenge and still
// gets the token itself.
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
      name: "Time desktop",
      workspaceId: current.workspace.id,
      scopes: [TIMER_SCOPE],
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
