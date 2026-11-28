import { createFileRoute, redirect } from "@tanstack/react-router";
import { accountUrl } from "~/features/accounts/account-links";

// Old links keep working: sign-up happens in Soroi Account.
export const Route = createFileRoute("/signup")({
  beforeLoad: () => {
    throw redirect({ href: accountUrl("/signup") });
  },
});
