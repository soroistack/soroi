import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { z } from "zod/v4";
import { accountLoginUrl, accountUrl } from "~/platform/account-links";
import { auth, viewerFromHeaders } from "~/platform/auth";

// Server functions for route beforeLoad. They live outside server/ because route files import them.

// Sends signed-out visitors to the Soroi Account login and brings them back to `redirect` afterwards.
export const requireUser = createServerFn({ method: "GET" })
  .validator(z.object({ redirect: z.string() }))
  .handler(async ({ data }) => {
    const user = await viewerFromHeaders(getRequestHeaders());
    if (!user) throw redirect({ href: accountLoginUrl(data.redirect) });
    if (!user.workspaceId) throw redirect({ href: accountUrl("/welcome") });
    return { user };
  });

// Clears the shared cookie, so this signs the user out of every Soroi app.
export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  await auth.signOut();
  return { ok: true };
});
