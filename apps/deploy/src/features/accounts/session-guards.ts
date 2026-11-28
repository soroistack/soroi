import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { z } from "zod/v4";
import { safeRedirectPath } from "~/features/accounts/accounts";
import { auth } from "~/features/accounts/server/auth";
import { env } from "~/platform/env";

// Server functions for route beforeLoad. They live outside server/ because route files import them.
// The Start compiler replaces the handlers with RPC calls in the client bundle.

async function sessionUser() {
  const session = await auth.api.getSession({ headers: getRequestHeaders() });
  if (!session) return null;
  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
  };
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

// For "/", which shows the public landing page to signed-out visitors.
export const getViewer = createServerFn({ method: "GET" }).handler(
  async () => ({ user: await sessionUser() }),
);

// For sign-in and sign-up pages. A signed-in visitor goes straight to `redirect`.
export const redirectSignedIn = createServerFn({ method: "GET" })
  .validator(z.object({ redirect: z.string().optional() }))
  .handler(async ({ data }) => {
    const session = await auth.api.getSession({ headers: getRequestHeaders() });
    if (session) throw redirect({ href: safeRedirectPath(data.redirect) });
  });

// Which social sign-in buttons to show. Never returns the client IDs or secrets.
export const getSignInMethods = createServerFn({ method: "GET" }).handler(
  () => ({
    github: Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
    google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
  }),
);
