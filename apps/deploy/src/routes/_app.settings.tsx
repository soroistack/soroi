import { createFileRoute } from "@tanstack/react-router";
import { AccountSettings } from "~/features/accounts/components/AccountSettings";
import { CiTokensCard } from "~/features/apps/components/CiTokensCard";
import { useT } from "~/features/i18n/use-t";
import { AiAgentsCard } from "~/features/mcp/components/AiAgentsCard";
import { WorkspaceSettings } from "~/features/workspaces/components/WorkspaceSettings";
import { PageHeader } from "~/ui/PageHeader";
import { pageTitle } from "~/features/i18n/page-title";

export const Route = createFileRoute("/_app/settings")({
  head: () => ({
    meta: [{ title: pageTitle("pageTitles.settings") }],
  }),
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
  const t = useT();
  const { user } = Route.useRouteContext();
  if (!user) return null;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-10 sm:px-8">
      <PageHeader
        title={t("routes.settings.settings")}
        description={t("routes.settings.yourAccountWorkspaceAnd")}
      />
      <AccountSettings name={user.name} email={user.email} />
      <WorkspaceSettings />
      <CiTokensCard />
      <AiAgentsCard />
    </main>
  );
}
