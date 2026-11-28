import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod/v4";
import { accountLoginUrl } from "~/features/accounts/account-links";

// Old links keep working: sign-in happens in Soroi Account.
export const Route = createFileRoute("/login")({
  validateSearch: z.object({ next: z.string().optional().catch(undefined) }),
  beforeLoad: ({ search }) => {
    const next =
      search.next?.startsWith("/") && !search.next.startsWith("//")
        ? search.next
        : "/";
    throw redirect({ href: accountLoginUrl(next) });
  },
});
