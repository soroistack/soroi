import { createFileRoute } from "@tanstack/react-router";
import { SettingsLayout } from "~/features/settings/components/SettingsLayout";
import { SshKeysSection } from "~/features/ssh-keys/components/SshKeysSection";

export const Route = createFileRoute("/settings/keys")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.sshKeys.list.queryOptions(),
    ),
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <SettingsLayout tab="keys">
      <SshKeysSection />
    </SettingsLayout>
  );
}
