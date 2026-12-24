import { isAuthError } from "@soroi/auth/errors";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { ProfilePage } from "~/features/profile/components/ProfilePage";
import { getProfile } from "~/features/profile/functions";

export const Route = createFileRoute("/_app/profile/")({
  // A link that could not add an e-mail comes back here with ?error=<code>.
  validateSearch: z.object({
    error: z
      .string()
      .optional()
      .transform((value) => (isAuthError(value) ? value : undefined)),
  }),
  loader: () => getProfile(),
  head: () => ({ meta: [{ title: "Profile · Soroi Account" }] }),
  component: ProfilePage,
});
