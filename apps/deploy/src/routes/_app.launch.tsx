import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { prefilledLaunchForm } from "~/features/projects/components/launch-form";
import { LaunchProject } from "~/features/projects/components/LaunchProject";
import { PageHeader } from "~/ui/PageHeader";

export const Route = createFileRoute("/_app/launch")({
  // Optional start values, e.g. from the landing page prompt.
  validateSearch: z.object({
    name: z.string().max(100).optional().catch(undefined),
    database: z.boolean().optional().catch(undefined),
    domain: z.string().max(253).optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: "Set up a project · Orbit" }] }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.projects.launchOptions.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.sshKeys.list.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.domains.contact.queryOptions(),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  const search = Route.useSearch();
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-4 py-6 sm:px-8 lg:py-8">
      <PageHeader
        title="Set up a project"
        description="A server with sensible defaults, plus the extras you need. One price, one approval."
      />
      <LaunchProject initial={prefilledLaunchForm(search)} />
    </main>
  );
}
