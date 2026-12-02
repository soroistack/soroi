import { getRouteApi, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { AgentRow } from "~/features/mcp/components/AgentRow";
import { WorkspaceAccessSection } from "~/features/mcp/components/WorkspaceAccessSection";
import { revokeAgent } from "~/features/mcp/functions";
import { CodeBlock } from "~/ui/CodeBlock";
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
        description="One connection gives your AI agent every Soroi app. You decide here what it may read and change."
      />
      <Section
        title="Connect an agent"
        description="Run this in your terminal, then sign in with Soroi in the browser window that opens. Other MCP clients take the same URL."
      >
        <div className="px-4 py-4 sm:px-5">
          <CodeBlock code={page.command} label="Copy command" />
        </div>
      </Section>
      {page.workspace ? (
        <WorkspaceAccessSection
          key={page.workspace.workspaceId}
          workspaceId={page.workspace.workspaceId}
          workspaceName={page.workspace.workspaceName}
          levels={page.workspace.apps}
          apps={page.apps}
          description="Applies to every connected agent at once. Switch workspace at the top to set another one."
        />
      ) : null}
      <Section
        title="Connected agents"
        description="Each agent you signed in. Disconnecting one ends its access at once."
      >
        {page.connections.length === 0 ? (
          <p className="text-fg-muted px-4 py-4 text-sm sm:px-5">
            No agent is connected yet.
          </p>
        ) : (
          <ul className="divide-line flex flex-col divide-y">
            {page.connections.map((agent) => (
              <AgentRow
                key={agent.id}
                agent={agent}
                now={page.now}
                onRevoke={(id) => void revoke(id)}
              />
            ))}
          </ul>
        )}
      </Section>
    </Page>
  );
}
