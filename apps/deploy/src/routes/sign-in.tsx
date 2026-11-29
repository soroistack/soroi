import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod/v4";
import {
  accountLoginUrl,
  safeRedirectPath,
} from "~/features/accounts/accounts";

// Sign-in lives in Soroi Account. Old links and the landing page still point here.
export const Route = createFileRoute("/sign-in")({
  validateSearch: z.object({
    redirect: z.string().optional().catch(undefined),
  }),
  beforeLoad: ({ search }) => {
    throw redirect({
      href: accountLoginUrl(safeRedirectPath(search.redirect)),
    });
  },
});
