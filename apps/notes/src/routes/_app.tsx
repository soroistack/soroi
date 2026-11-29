import { createFileRoute, redirect } from "@tanstack/react-router";
import { getSession } from "~/features/session/functions";
import { AppShell } from "~/features/shell/components/AppShell";
import { accountLoginUrl, accountUrl } from "~/platform/account-links";

export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location }) => {
    const session = await getSession();
    if (!session) throw redirect({ href: accountLoginUrl(location.href) });
    if (!session.workspace) throw redirect({ href: accountUrl("/welcome") });
    return { session };
  },
  // The sidebar, ⌘K and page links all read the page list, so it loads with the shell.
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(context.trpc.pages.list.queryOptions()),
  component: AppShell,
});
