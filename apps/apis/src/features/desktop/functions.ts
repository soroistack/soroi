import { createServerFn } from "@tanstack/react-start";
import { isChallenge } from "~/features/desktop/challenge";
import { putGrant } from "~/features/desktop/grants";
import { UPLOAD_SCOPE } from "~/features/upload-api/scope";
import { auth } from "~/platform/auth";

// Makes an API token for Roundtrip in one of the person's workspaces, and keeps it for one PKCE
// exchange. The token starts with `ap_`. Needs a sign-in in the last 15 minutes. Else it returns
// reauth_required, and the page sends the person to Account's /reauth.
export const connectDesktop = createServerFn({ method: "POST" })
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
      name: "Roundtrip",
      workspaceId: workspace.id,
      scopes: [UPLOAD_SCOPE],
      expiresInDays: 365,
    });
    if (!result.ok) return result;
    const code = putGrant(
      {
        token: result.token,
        userId: user.id,
        email: user.email,
        workspace: workspace.name,
      },
      data.challenge,
    );
    return { ok: true as const, code };
  });
