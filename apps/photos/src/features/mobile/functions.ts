import { createServerFn } from "@tanstack/react-start";
import { isChallenge } from "~/features/mobile/challenge";
import { putGrant } from "~/features/mobile/grants";
import { auth } from "~/platform/auth";

// The workspaces the person can bind the phone's token to.
export const phoneWorkspaces = createServerFn().handler(async () => {
  const [current, rows] = await Promise.all([
    auth.workspaces.current(),
    auth.workspaces.list(),
  ]);
  return {
    currentId: current?.workspace.id ?? null,
    workspaces: rows.map((row) => ({
      id: row.workspace.id,
      name: row.workspace.name,
    })),
  };
});

// Makes an API token for the phone app and keeps it for one PKCE exchange. It is the desktop
// app's kind (`ph_`, scope photos). Tokens need a workspace; Photos reads only the person from it.
// Needs a sign-in in the last 15 minutes. Else it returns reauth_required, and the page sends the
// person to Account's /reauth.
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
      name: "Photos phone",
      workspaceId: workspace.id,
      scopes: ["photos"],
      expiresInDays: 365,
    });
    if (!result.ok) return result;
    const code = putGrant(
      { token: result.token, email: user.email, workspace: workspace.name },
      data.challenge,
    );
    return { ok: true as const, code };
  });
