import { createServerFn } from "@tanstack/react-start";
import { isChallenge } from "~/features/connect/challenge";
import { putGrant } from "~/features/connect/grants";
import { auth } from "~/platform/auth";

// Makes an API token for the phone app and keeps it for one PKCE exchange.
// Tokens are bound to a workspace; Split reads only the person from it.
// Needs a sign-in in the last 15 minutes. Else it returns reauth_required, and the page sends
// the person to Account's /reauth.
export const connectApp = createServerFn({ method: "POST" })
  .validator((data: { challenge: string }) => data)
  .handler(async ({ data }) => {
    if (!isChallenge(data.challenge)) {
      return { ok: false as const, error: "forbidden" as const };
    }
    const current = await auth.workspaces.current();
    const user = await auth.user();
    if (!current || !user) {
      return { ok: false as const, error: "forbidden" as const };
    }
    const result = await auth.tokens.create({
      name: "Soroi Split phone",
      workspaceId: current.workspace.id,
      scopes: ["split"],
      expiresInDays: 365,
    });
    if (!result.ok) return result;
    const code = putGrant(
      {
        token: result.token,
        email: user.email,
      },
      data.challenge,
    );
    return { ok: true as const, code };
  });
