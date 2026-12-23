import { createServerFn } from "@tanstack/react-start";
import { z } from "zod/v4";
import { acceptInvite, inviteInfo } from "~/features/find/server/sharing";
import { auth } from "~/platform/auth";

const code = z.string().min(1).max(200);

/**
 * The name of the person who sent the invite link, or null when the link is used up or expired.
 * Not the e-mail or id: anyone with the link gets this, also signed out.
 */
export const inviteOwnerFn = createServerFn()
  .validator((data: unknown) => code.parse(data))
  .handler(async ({ data }) => (await inviteInfo(data))?.name ?? null);

export const acceptInviteFn = createServerFn({ method: "POST" })
  .validator((data: unknown) =>
    z.object({ code, shareBack: z.boolean() }).parse(data),
  )
  .handler(async ({ data }) => {
    const user = await auth.user();
    if (!user) return { ok: false as const, error: "signed_out" as const };
    return acceptInvite(user.id, data.code, data.shareBack);
  });
