import { createServerFn } from "@tanstack/react-start";
import { isChallenge } from "~/features/connect/challenge";
import { putGrant } from "~/features/connect/grants";
import { auth } from "~/platform/auth";

// An API token for the desktop or phone app, bound to the current workspace. The token alone
// opens nothing: the vault still needs the master password and the secret key on the device.
// Needs a sign-in in the last 15 minutes, or the password. Else it returns reauth_required.
async function makeToken(name: string, password?: string) {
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
    password,
  });
  if (!result.ok) return result;
  return {
    ok: true as const,
    token: result.token,
    workspace: current.workspace.name,
    email: user.email,
  };
}

export const connectDesktop = createServerFn({ method: "POST" })
  .validator((data: { password?: string }) => data)
  .handler(async ({ data }) => {
    const result = await makeToken("Soroi Secrets desktop", data.password);
    if (!result.ok) return result;
    return { ...result, code: null };
  });

// The phone gets a one-time code. Only the app with the PKCE verifier turns it into the token.
export const connectMobile = createServerFn({ method: "POST" })
  .validator((data: { challenge: string; password?: string }) => data)
  .handler(async ({ data }) => {
    if (!isChallenge(data.challenge)) {
      return { ok: false as const, error: "forbidden" as const };
    }
    const result = await makeToken("Soroi Secrets phone", data.password);
    if (!result.ok) return result;
    const code = putGrant(
      { token: result.token, workspace: result.workspace, email: result.email },
      data.challenge,
    );
    return { ...result, token: null, code };
  });
