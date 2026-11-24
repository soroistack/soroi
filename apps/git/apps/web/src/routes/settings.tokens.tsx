import { createFileRoute } from "@tanstack/react-router";
import { TokensSection } from "~/features/access-tokens/components/TokensSection";
import { SettingsLayout } from "~/features/settings/components/SettingsLayout";

export const Route = createFileRoute("/settings/tokens")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.accessTokens.list.queryOptions(),
    ),
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <SettingsLayout tab="tokens">
      <TokensSection />
    </SettingsLayout>
  );
}
