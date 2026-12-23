import { createFileRoute, redirect } from "@tanstack/react-router";
import { UsesPage } from "~/features/pinned-apps/components/UsesPage";
import { getSession } from "~/features/session/functions";

export const Route = createFileRoute("/welcome_/apps")({
  beforeLoad: async ({ location }) => {
    if (!(await getSession()))
      throw redirect({ to: "/login", search: { next: location.href } });
  },
  head: () => ({ meta: [{ title: "Your apps · Soroi Account" }] }),
  component: UsesPage,
});
