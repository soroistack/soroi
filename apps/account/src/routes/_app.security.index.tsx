import { isAuthError } from "@soroi/auth/errors";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { SecurityPage } from "~/features/security/components/SecurityPage";
import { getSecurity } from "~/features/security/functions";

export const Route = createFileRoute("/_app/security/")({
  // A failed Google link comes back here with ?error=<code>.
  validateSearch: z.object({
    error: z
      .string()
      .optional()
      .transform((value) => (isAuthError(value) ? value : undefined)),
  }),
  loader: () => getSecurity(),
  head: () => ({ meta: [{ title: "Security · Soroi Account" }] }),
  component: SecurityPage,
});
