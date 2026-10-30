import { createFileRoute } from "@tanstack/react-router";
import { LaunchProject } from "~/features/projects/components/LaunchProject";
import { PageHeader } from "~/ui/PageHeader";

export const Route = createFileRoute("/_app/launch")({
  head: () => ({ meta: [{ title: "Set up a project · Orbit" }] }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.projects.launchOptions.queryOptions(),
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
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-4 py-6 sm:px-8 lg:py-8">
      <PageHeader
        title="Set up a project"
        description="A server with sensible defaults, plus the extras you need. One price, one approval."
      />
      <LaunchProject />
    </main>
  );
}
