import { createFileRoute } from "@tanstack/react-router";
import { RunnersSection } from "~/features/pipelines/components/RunnersSection";
import { SettingsLayout } from "~/features/settings/components/SettingsLayout";

export const Route = createFileRoute("/settings/runners")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.runners.view.queryOptions(),
    ),
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <SettingsLayout tab="runners">
      <RunnersSection />
    </SettingsLayout>
  );
}
