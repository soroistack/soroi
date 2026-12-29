import { createServerFn } from "@tanstack/react-start";
import { z } from "zod/v4";
import { namePlayer } from "~/features/runs/server/service";
import { auth } from "~/platform/auth";

// Makes an API token for a game on this person's computer and keeps the name for the leaderboards.
// Needs a sign-in in the last 15 minutes. Else it returns reauth_required, and the page sends
// the person to Account's /reauth.
export const connectDesktop = createServerFn({ method: "POST" })
  .validator(z.object({ name: z.string().trim().min(1).max(20) }))
  .handler(async ({ data }) => {
    const user = await auth.user();
    if (!user) return { ok: false as const, error: "forbidden" as const };
    const result = await auth.tokens.create({
      name: "Soroi Games",
      scopes: ["games"],
      expiresInDays: 365,
    });
    if (!result.ok) return result;
    // A tab or a new line would break the board that the game reads.
    await namePlayer(user.id, data.name.replace(/\s+/g, " "));
    return { ok: true as const, token: result.token };
  });
