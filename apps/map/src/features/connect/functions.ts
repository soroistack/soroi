import { createServerFn } from "@tanstack/react-start";
import { isChallenge } from "~/features/connect/challenge";
import { putGrant } from "~/features/connect/grants";
import { auth } from "~/platform/auth";

// Makes an API token for the Soroi Find phone app and keeps it for one PKCE exchange.
// Map ignores workspaces, so the token belongs to the person only.
// Needs a sign-in in the last 15 minutes. Else it returns reauth_required, and the page sends
// the person to Account's /reauth.
export const connectApp = createServerFn({ method: "POST" })
  .validator((data: { challenge: string }) => data)
  .handler(async ({ data }) => {
    if (!isChallenge(data.challenge)) {
      return { ok: false as const, error: "forbidden" as const };
    }
    const user = await auth.user();
    if (!user) return { ok: false as const, error: "forbidden" as const };
    const result = await auth.tokens.create({
      name: "Soroi Find phone",
      scopes: ["find"],
      expiresInDays: 365,
    });
    if (!result.ok) return result;
    const code = putGrant(
      { token: result.token, email: user.email },
      data.challenge,
    );
    return { ok: true as const, code };
  });
