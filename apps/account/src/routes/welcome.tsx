import { createFileRoute, redirect } from "@tanstack/react-router";
import { WelcomePage } from "~/features/session/components/WelcomePage";
import { getSession } from "~/features/session/functions";

export const Route = createFileRoute("/welcome")({
  beforeLoad: async ({ location }) => {
    if (!(await getSession()))
      throw redirect({ to: "/login", search: { next: location.href } });
  },
  head: () => ({ meta: [{ title: "New workspace · Soroi Account" }] }),
  component: WelcomePage,
});
