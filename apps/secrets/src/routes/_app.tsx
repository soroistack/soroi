import { createFileRoute, redirect } from "@tanstack/react-router";
import { getSession } from "~/features/session/functions";
import { AppShell } from "~/features/shell/components/AppShell";

export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location }) => {
    const session = await getSession();
    if (!session)
      throw redirect({ to: "/login", search: { next: location.href } });
    if (!session.workspace) throw redirect({ to: "/welcome" });
    return { session };
  },
  // ⌘K must work on the first keypress, so the small search list loads with the shell.
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.secrets.search.queryOptions(),
    ),
  component: AppShell,
});
