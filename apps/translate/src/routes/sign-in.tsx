import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod/v4";
import { safeRedirectPath } from "~/features/accounts/accounts";
import { accountLoginUrl } from "~/platform/account-links";

// Old links keep working: sign-in happens in Soroi Account.
export const Route = createFileRoute("/sign-in")({
  validateSearch: z.object({ redirect: z.string().optional() }),
  beforeLoad: ({ search }) => {
    throw redirect({
      href: accountLoginUrl(safeRedirectPath(search.redirect)),
    });
  },
});
