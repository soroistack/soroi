import { useSuspenseQuery } from "@tanstack/react-query";
import { IntegrationCard } from "~/features/integrations/components/IntegrationCard";
import { useTRPC } from "~/platform/trpc-client";
import { SectionHeader } from "~/ui/SectionHeader";

export function IntegrationsSection() {
  const trpc = useTRPC();
  const { data: integrations } = useSuspenseQuery(
    trpc.integrations.list.queryOptions(),
  );
  return (
    <section className="space-y-4">
      <SectionHeader
        title="Integrations"
        description="Connect GitHub and GitLab to pick their repositories when you import or mirror one. The token is stored on this server and never shown again."
      />
      <IntegrationCard
        provider="github"
        connected={integrations.filter((i) => i.provider === "github")}
      />
      <IntegrationCard
        provider="gitlab"
        connected={integrations.filter((i) => i.provider === "gitlab")}
      />
    </section>
  );
}
