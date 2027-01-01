import { createServerFn } from "@tanstack/react-start";
import { isChallenge } from "~/features/mobile/challenge";
import { putGrant } from "~/features/mobile/grants";
import { auth } from "~/platform/auth";

// Makes an API token for the phone or desktop app in one of the person's workspaces, and keeps it for
// one PKCE exchange. The token starts with `ch_` and has the scope chat.
// Needs a sign-in in the last 15 minutes. Else it returns reauth_required, and the page sends the
// person to Account's /reauth.
export const connectApp = createServerFn({ method: "POST" })
  .validator(
    (data: {
      app: "phone" | "desktop";
      challenge: string;
      workspaceId: string;
    }) => data,
  )
  .handler(async ({ data }) => {
    const user = await auth.user();
    const workspace = (await auth.workspaces.list()).find(
      (row) => row.workspace.id === data.workspaceId,
    )?.workspace;
    if (!isChallenge(data.challenge) || !user || !workspace) {
      return { ok: false as const, error: "forbidden" as const };
    }
    const result = await auth.tokens.create({
      name: data.app === "desktop" ? "Chat desktop" : "Chat phone",
      workspaceId: workspace.id,
      scopes: ["chat"],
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
