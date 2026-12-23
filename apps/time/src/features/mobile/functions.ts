import { createServerFn } from "@tanstack/react-start";
import { isChallenge } from "~/features/mobile/challenge";
import { putGrant } from "~/features/mobile/grants";
import { TIMER_SCOPE } from "~/features/timer-api/timer-scope";
import { auth } from "~/platform/auth";

// Makes an API token for the phone app in the workspace the person picked, and keeps it for one
// PKCE exchange. Needs a sign-in in the last 15 minutes. Else it returns reauth_required, and the
// page sends the person to Account's /reauth.
export const connectPhone = createServerFn({ method: "POST" })
  .validator((data: { challenge: string; workspaceId: string }) => data)
  .handler(async ({ data }) => {
    const user = await auth.user();
    const workspace = (await auth.workspaces.list()).find(
      (row) => row.workspace.id === data.workspaceId,
    )?.workspace;
    if (!isChallenge(data.challenge) || !user || !workspace) {
      return { ok: false as const, error: "forbidden" as const };
    }
    const result = await auth.tokens.create({
      name: "Time phone",
      workspaceId: workspace.id,
      scopes: [TIMER_SCOPE],
      expiresInDays: 365,
    });
    if (!result.ok) return result;
    const code = putGrant(
      {
        token: result.token,
        email: user.email,
        workspace: workspace.name,
        workspaceId: workspace.id,
      },
      data.challenge,
    );
    return { ok: true as const, code };
  });
