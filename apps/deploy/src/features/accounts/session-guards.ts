import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { z } from "zod/v4";
import { safeRedirectPath } from "~/features/accounts/accounts";
import { auth } from "~/features/accounts/server/auth";
import { env } from "~/platform/env";

// Server functions for route beforeLoad. They live outside server/ because route files import them.
// The Start compiler replaces the handlers with RPC calls in the client bundle.

// Sends signed-out visitors to /sign-in and brings them back to `redirect` afterwards.
export const requireUser = createServerFn({ method: "GET" })
  .validator(z.object({ redirect: z.string() }))
  .handler(async ({ data }) => {
    const session = await auth.api.getSession({ headers: getRequestHeaders() });
    if (!session) {
      throw redirect({
        to: "/sign-in",
        search: { redirect: safeRedirectPath(data.redirect) },
      });
    }
    return {
      user: {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
      },
    };
  });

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
