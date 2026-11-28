import { createFileRoute } from "@tanstack/react-router";
import { SettingsLayout } from "~/features/settings/components/SettingsLayout";
import { WorkspacesSection } from "~/features/settings/components/WorkspacesSection";

export const Route = createFileRoute("/settings/workspaces")({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <SettingsLayout tab="workspaces">
      <WorkspacesSection />
    </SettingsLayout>
  );
}
