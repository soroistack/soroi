import { createFileRoute, redirect } from "@tanstack/react-router";
import { PersonalShell } from "~/features/personal/components/PersonalShell";
import { SpaceContext } from "~/features/personal/components/space-context";
import { getSession } from "~/features/session/functions";
import { accountLoginUrl } from "~/platform/account-links";

// Personal chats need an account, but no workspace.
export const Route = createFileRoute("/personal")({
  beforeLoad: async ({ location }) => {
    const session = await getSession();
    if (!session) throw redirect({ href: accountLoginUrl(location.href) });
    return { session };
  },
  loader: async ({ context: { queryClient, trpc } }) => {
    await Promise.all([
      queryClient.ensureQueryData(
        trpc.personal.channels.sidebar.queryOptions(),
      ),
      queryClient.ensureQueryData(trpc.personal.members.list.queryOptions()),
      queryClient.ensureQueryData(trpc.personal.emojis.list.queryOptions()),
      queryClient.ensureQueryData(trpc.personal.calls.open.queryOptions()),
      queryClient.ensureQueryData(trpc.personal.waiting.queryOptions()),
      queryClient.ensureQueryData(trpc.personal.requests.list.queryOptions()),
      queryClient.ensureQueryData(trpc.personal.link.mine.queryOptions()),
      queryClient.ensureQueryData(trpc.personal.blocks.list.queryOptions()),
      queryClient.ensureQueryData(
        trpc.channels.unreadByWorkspace.queryOptions(),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <SpaceContext value="personal">
      <PersonalShell />
    </SpaceContext>
  );
}
