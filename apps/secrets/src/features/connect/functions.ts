import { createServerFn } from "@tanstack/react-start";
import { isChallenge } from "~/features/connect/challenge";
import { putGrant } from "~/features/connect/grants";
import { auth } from "~/platform/auth";

// An API token for the desktop or phone app, bound to the current workspace. The token alone
// opens nothing: the vault still needs the master password and the secret key on the device.
// Needs a sign-in in the last 15 minutes. Else it returns reauth_required, and the page sends
// the person to Account's /reauth.
async function makeToken(name: string) {
  const current = await auth.workspaces.current();
  const user = await auth.user();
  if (!current || !user) {
    return { ok: false as const, error: "forbidden" as const };
  }
  const result = await auth.tokens.create({
    name,
    workspaceId: current.workspace.id,
    scopes: ["secrets"],
    expiresInDays: 365,
  });
  if (!result.ok) return result;
  return {
    ok: true as const,
    token: result.token,
    workspace: current.workspace.name,
    email: user.email,
  };
}

// An app gets a one-time code. Only the app with the PKCE verifier turns it into the token.
// An old version of the desktop app sends no challenge and still gets the token itself.
export const connectDesktop = createServerFn({ method: "POST" })
  .validator((data: { challenge?: string }) => data)
  .handler(async ({ data: { challenge } }) => {
    if (challenge !== undefined && !isChallenge(challenge)) {
      return { ok: false as const, error: "forbidden" as const };
    }
    const result = await makeToken("Soroi Secrets desktop");
    if (!result.ok) return result;
    const { token, workspace, email } = result;
    if (!challenge) return { ...result, code: null };
    const code = putGrant({ token, workspace, email }, challenge);
    return { ...result, token: null, code };
  });

export const connectMobile = createServerFn({ method: "POST" })
  .validator((data: { challenge: string }) => data)
  .handler(async ({ data }) => {
    if (!isChallenge(data.challenge)) {
      return { ok: false as const, error: "forbidden" as const };
    }
    const result = await makeToken("Soroi Secrets phone");
    if (!result.ok) return result;
    const code = putGrant(
      { token: result.token, workspace: result.workspace, email: result.email },
      data.challenge,
    );
    return { ...result, token: null, code };
  });
