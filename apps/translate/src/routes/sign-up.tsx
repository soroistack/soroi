import { createFileRoute, redirect } from "@tanstack/react-router";
import { accountUrl } from "~/platform/account-links";

// Old links keep working: sign-up happens in Soroi Account.
export const Route = createFileRoute("/sign-up")({
  beforeLoad: () => {
    throw redirect({ href: accountUrl("/signup") });
  },
});
