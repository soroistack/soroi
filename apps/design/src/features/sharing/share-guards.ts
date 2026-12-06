import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { z } from "zod/v4";
import { joinByToken } from "~/features/prototypes/server/service";
import { viewerFromHeaders } from "~/platform/auth";
import { db } from "~/platform/db";

// A signed-in person who opens a share link joins the prototype and lands on its normal page,
// so their agent can reach it over MCP too. Signed-out visitors stay on the public page.
export const openShareLink = createServerFn({ method: "GET" })
  .validator(z.object({ token: z.string().max(64) }))
  .handler(async ({ data }) => {
    const viewer = await viewerFromHeaders(getRequestHeaders());
    if (!viewer) return { signedIn: false as const };
    const joined = await joinByToken(db, data.token, {
      userId: viewer.id,
      workspaceId: viewer.workspaceId,
    });
    if (!joined) return { signedIn: true as const, missing: true };
    throw redirect({
      to: "/p/$prototypeId",
      params: { prototypeId: joined.prototypeId },
    });
  });
