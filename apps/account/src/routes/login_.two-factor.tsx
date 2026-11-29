import { createFileRoute, redirect } from "@tanstack/react-router";
import { TwoFactorPage } from "~/features/session/components/TwoFactorPage";
import { getSession } from "~/features/session/functions";

export const Route = createFileRoute("/login_/two-factor")({
  beforeLoad: async () => {
    if (await getSession()) throw redirect({ to: "/" });
  },
  head: () => ({ meta: [{ title: "Enter your code · Soroi Account" }] }),
  component: TwoFactorPage,
});
