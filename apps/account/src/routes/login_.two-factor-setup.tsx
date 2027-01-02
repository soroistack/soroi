import { createFileRoute, redirect } from "@tanstack/react-router";
import { TwoFactorSetupPage } from "~/features/session/components/TwoFactorSetupPage";
import { getSession } from "~/features/session/functions";

export const Route = createFileRoute("/login_/two-factor-setup")({
  beforeLoad: async () => {
    if (await getSession()) throw redirect({ to: "/" });
  },
  head: () => ({ meta: [{ title: "Protect your account · Soroi Account" }] }),
  component: TwoFactorSetupPage,
});
