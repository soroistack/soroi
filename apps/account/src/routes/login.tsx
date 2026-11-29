import { isAuthError } from "@soroi/auth/errors";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod/v4";
import { LoginPage } from "~/features/session/components/LoginPage";
import { getSession, getSignInOptions } from "~/features/session/functions";
import { safeNext } from "~/features/session/safe-next";

export const Route = createFileRoute("/login")({
  // `error` comes from failed Google sign-ins and links, `verified` from a sign-up link opened in another browser.
  validateSearch: z.object({
    next: z.string().optional().transform(safeNext),
    error: z
      .string()
      .optional()
      .transform((value) => (isAuthError(value) ? value : undefined)),
    verified: z.string().optional(),
  }),
  beforeLoad: async ({ search }) => {
    if (await getSession()) throw redirect({ href: search.next ?? "/" });
  },
  loader: () => getSignInOptions(),
  head: () => ({ meta: [{ title: "Sign in · Soroi Account" }] }),
  component: LoginPage,
});
