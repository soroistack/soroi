import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { z } from "zod/v4";
import { safeRedirectPath } from "~/features/accounts/accounts";
import { auth } from "~/features/accounts/server/auth";

// Server functions for route beforeLoad. They live outside server/ because route files import them.

async function sessionUser() {
  const session = await auth.api.getSession({ headers: getRequestHeaders() });
  if (!session) return null;
  const { id, name, email } = session.user;
  return { id, name, email };
}

// Sends signed-out visitors to /sign-in and brings them back to `redirect` afterwards.
export const requireUser = createServerFn({ method: "GET" })
  .validator(z.object({ redirect: z.string() }))
  .handler(async ({ data }) => {
    const user = await sessionUser();
    if (!user) {
      throw redirect({
        to: "/sign-in",
        search: { redirect: safeRedirectPath(data.redirect) },
      });
    }
    return { user };
  });

// For sign-in and sign-up pages. A signed-in visitor goes straight to `redirect`.
export const redirectSignedIn = createServerFn({ method: "GET" })
  .validator(z.object({ redirect: z.string().optional() }))
  .handler(async ({ data }) => {
    if (await sessionUser()) {
      throw redirect({ href: safeRedirectPath(data.redirect) });
    }
  });
