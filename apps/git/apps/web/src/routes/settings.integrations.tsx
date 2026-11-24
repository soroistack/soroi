import { createFileRoute } from "@tanstack/react-router";
import { IntegrationsSection } from "~/features/integrations/components/IntegrationsSection";
import { SettingsLayout } from "~/features/settings/components/SettingsLayout";

export const Route = createFileRoute("/settings/integrations")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.integrations.list.queryOptions(),
    ),
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <SettingsLayout tab="integrations">
      <IntegrationsSection />
    </SettingsLayout>
  );
}
