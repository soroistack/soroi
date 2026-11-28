import { createFileRoute } from "@tanstack/react-router";
import { useViewer } from "~/features/accounts/use-viewer";
import { AppearanceSection } from "~/features/settings/components/AppearanceSection";
import { SettingsLayout } from "~/features/settings/components/SettingsLayout";

export const Route = createFileRoute("/settings/appearance")({
  component: RouteComponent,
});

function RouteComponent() {
  const viewer = useViewer();
  return (
    <SettingsLayout tab="appearance">
      <AppearanceSection theme={viewer?.theme ?? "system"} />
    </SettingsLayout>
  );
}
