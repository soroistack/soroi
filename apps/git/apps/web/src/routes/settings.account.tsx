import { createFileRoute } from "@tanstack/react-router";
import { useViewer } from "~/features/accounts/use-viewer";
import { AccountSection } from "~/features/settings/components/AccountSection";
import { SettingsLayout } from "~/features/settings/components/SettingsLayout";

export const Route = createFileRoute("/settings/account")({
  component: RouteComponent,
});

function RouteComponent() {
  const viewer = useViewer();
  return (
    <SettingsLayout tab="account">
      {viewer && <AccountSection viewer={viewer} />}
    </SettingsLayout>
  );
}
