import { getRouteApi, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { AgentSection } from "~/features/mcp/components/AgentSection";
import { ComputerSection } from "~/features/mcp/components/ComputerSection";
import { ConnectAgent } from "~/features/mcp/components/ConnectAgent";
import { revokeAgent } from "~/features/mcp/functions";
import { Page } from "~/ui/Page";
import { PageHeader } from "~/ui/PageHeader";
import { Section } from "~/ui/Section";

const route = getRouteApi("/_app/agents/");

export function AgentsPage() {
  const page = route.useLoaderData();
  const router = useRouter();

  async function revoke(id: string) {
    const result = await revokeAgent({ data: { id } });
    if (!result.ok)
      return void toast.error("That agent is already disconnected.");
    toast.success("Disconnected. The agent must sign in again to reconnect.");
    await router.invalidate();
  }

  return (
    <Page>
      <PageHeader
        title="MCP"
        description="One connection gives your AI agent every Soroi app in one workspace. You decide per agent what it may read and change, and changes apply without connecting again."
      />
      <Section
        title="Connect an agent"
        description="Pick your agent and follow the steps. When you sign in with Soroi, you pick the workspace and what the agent may do."
      >
        <ConnectAgent url={page.mcpUrl} />
      </Section>
      {page.computer ? <ComputerSection computer={page.computer} /> : null}
      {page.agents.length === 0 ? (
        <Section title="Connected agents">
          <p className="text-fg-muted px-4 py-4 text-sm sm:px-5">
            No agent is connected yet.
          </p>
        </Section>
      ) : (
        page.agents.map((agent) => (
          <AgentSection
            key={agent.id}
            agent={agent}
            apps={page.apps}
            now={page.now}
            defaultOpen={page.agents.length === 1}
            onRevoke={(id) => void revoke(id)}
          />
        ))
      )}
    </Page>
  );
}
