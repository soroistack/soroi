import { createFileRoute } from "@tanstack/react-router";
import { CliSection } from "~/features/settings/components/CliSection";
import { SettingsLayout } from "~/features/settings/components/SettingsLayout";
import { getCliInfo } from "~/features/settings/settings-data";

export const Route = createFileRoute("/settings/cli")({
  loader: () => getCliInfo(),
  component: RouteComponent,
});

function RouteComponent() {
  const info = Route.useLoaderData();
  return (
    <SettingsLayout tab="cli">
      <CliSection {...info} />
    </SettingsLayout>
  );
}
