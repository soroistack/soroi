import { createServerFn } from "@tanstack/react-start";
import { isChallenge } from "~/features/connect/challenge";
import { putGrant } from "~/features/connect/grants";
import { auth } from "~/platform/auth";

// Makes an API token for the phone app and keeps it for one PKCE exchange.
// Needs a sign-in in the last 15 minutes, or the password. Else it returns reauth_required.
export const connectPhone = createServerFn({ method: "POST" })
  .validator((data: { challenge: string; password?: string }) => data)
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
      name: "Soroi Calendar phone",
      workspaceId: current.workspace.id,
      scopes: ["calendar"],
      expiresInDays: 365,
      password: data.password,
    });
    if (!result.ok) return result;
    const code = putGrant(
      {
        token: result.token,
        workspace: current.workspace.name,
        email: user.email,
      },
      data.challenge,
    );
    return { ok: true as const, code };
  });
