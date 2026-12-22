import { createFileRoute } from "@tanstack/react-router";
import { AccountSettings } from "~/features/accounts/components/AccountSettings";
import { CiTokensCard } from "~/features/apps/components/CiTokensCard";
import { AiAgentsCard } from "~/features/mcp/components/AiAgentsCard";
import { ApprovalLevelCard } from "~/features/workspaces/components/ApprovalLevelCard";
import { WorkspaceSettings } from "~/features/workspaces/components/WorkspaceSettings";
import { PageHeader } from "~/ui/PageHeader";

export const Route = createFileRoute("/_app/settings")({
  head: () => ({ meta: [{ title: "Settings · Soroi Deploy" }] }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.workspaces.me.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.apps.ciTokens.queryOptions(),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { user } = Route.useRouteContext();
  if (!user) return null;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-10 sm:px-8">
      <PageHeader
        title="Settings"
        description="Your account, workspace and agents."
      />
      <AccountSettings name={user.name} email={user.email} />
      <WorkspaceSettings />
      <ApprovalLevelCard />
      <CiTokensCard />
      <AiAgentsCard />
    </main>
  );
}
