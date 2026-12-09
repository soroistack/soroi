import { createFileRoute } from "@tanstack/react-router";
import { LaunchServerWizard } from "~/features/servers/components/LaunchServerWizard";
import { pageTitle } from "~/features/i18n/page-title";

export const Route = createFileRoute("/_app/servers/new")({
  head: () => ({
    meta: [{ title: pageTitle("pageTitles.launchServer") }],
  }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.servers.createOptions.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.sshKeys.list.queryOptions(),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <LaunchServerWizard />
    </main>
  );
}
