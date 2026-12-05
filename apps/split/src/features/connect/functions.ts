import { createServerFn } from "@tanstack/react-start";
import { isChallenge } from "~/features/connect/challenge";
import { putGrant } from "~/features/connect/grants";
import { auth } from "~/platform/auth";

export type Device = "phone" | "desktop";

const TOKEN_NAMES: Record<Device, string> = {
  phone: "Soroi Split phone",
  desktop: "Soroi Split desktop",
};

// Makes an API token for the phone or desktop app and keeps it for one PKCE exchange.
// Needs a sign-in in the last 15 minutes, or the password. Else it returns reauth_required.
export const connectApp = createServerFn({ method: "POST" })
  .validator(
    (data: { device: Device; challenge: string; password?: string }) => data,
  )
  .handler(async ({ data }) => {
    if (!isChallenge(data.challenge) || !(data.device in TOKEN_NAMES)) {
      return { ok: false as const, error: "forbidden" as const };
    }
    const current = await auth.workspaces.current();
    const user = await auth.user();
    if (!current || !user) {
      return { ok: false as const, error: "forbidden" as const };
    }
    const result = await auth.tokens.create({
      name: TOKEN_NAMES[data.device],
      workspaceId: current.workspace.id,
      scopes: ["split"],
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
