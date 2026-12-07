import { getRouteApi, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { AgentSection } from "~/features/mcp/components/AgentSection";
import { ConnectCommand } from "~/features/mcp/components/ConnectCommand";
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
        description="Run this in your terminal, then sign in with Soroi in the browser window that opens and pick the workspace. Other MCP clients take the same URL."
      >
        <ConnectCommand url={page.mcpUrl} />
      </Section>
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
