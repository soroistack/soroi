import { createFileRoute, redirect } from "@tanstack/react-router";
import { WelcomePage } from "~/features/session/components/WelcomePage";
import { getSession } from "~/features/session/functions";

export const Route = createFileRoute("/welcome")({
  beforeLoad: async ({ location }) => {
    const session = await getSession();
    if (!session)
      throw redirect({ to: "/login", search: { next: location.href } });
    return { firstWorkspace: session.workspaces.length === 0 };
  },
  head: () => ({ meta: [{ title: "New workspace · Soroi Account" }] }),
  component: WelcomePage,
});
