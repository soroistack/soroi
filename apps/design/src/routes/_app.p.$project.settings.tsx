import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "~/features/projects/components/SettingsPage";

export const Route = createFileRoute("/_app/p/$project/settings")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(
      context.trpc.projects.get.queryOptions({ project: params.project }),
    ),
  head: () => ({ meta: [{ title: "Settings · Soroi Design" }] }),
  component: SettingsRoute,
});

function SettingsRoute() {
  const { project } = Route.useParams();
  return <SettingsPage key={project} slug={project} />;
}
