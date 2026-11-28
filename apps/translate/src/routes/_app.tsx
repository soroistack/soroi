import { createFileRoute } from "@tanstack/react-router";
import { requireUser } from "~/features/accounts/session-guards";
import { AppShell } from "~/features/shell/components/AppShell";

export const Route = createFileRoute("/_app")({
  beforeLoad: ({ location }) =>
    requireUser({ data: { redirect: location.href } }),
  component: AppShell,
});
