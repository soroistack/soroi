import type { Integration } from "../app/types";
import { SectionHeader } from "../ui/SectionHeader";
import { IntegrationCard } from "./IntegrationCard";

export function IntegrationsSection({ integrations }: { integrations: Integration[] }) {
  return (
    <section className="space-y-4">
      <SectionHeader
        title="Integrations"
        description="Connect GitHub and GitLab to pick their repositories when you import or mirror one. The token is stored on this server and never shown again."
      />
      <IntegrationCard provider="github" connected={integrations.filter((i) => i.provider === "github")} />
      <IntegrationCard provider="gitlab" connected={integrations.filter((i) => i.provider === "gitlab")} />
    </section>
  );
}
