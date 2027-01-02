import { RECENT_MS } from "@soroi/auth";
import { createServerFn } from "@tanstack/react-start";
import { isChallenge } from "~/features/connect/challenge";
import { putGrant } from "~/features/connect/grants";
import { auth } from "~/platform/auth";

// Makes an API token for the desktop app. Tokens need a workspace, but Calendar reads only the
// person from it, so any workspace of the person works.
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
      name: "Calendar desktop",
      workspaceId: current.workspace.id,
      scopes: ["calendar"],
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

// True when the browser signed in or confirmed it is the person in the last 15 minutes.
// The connect page asks Account first otherwise, so one click on Connect is enough.
export const signedInRecently = createServerFn().handler(async () => {
  const current = await auth.session();
  const at = current?.reauthAt?.getTime();
  return at !== undefined && Date.now() - at < RECENT_MS;
});
