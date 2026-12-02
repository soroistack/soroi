import { createFileRoute } from "@tanstack/react-router";
import { AgentConnections } from "~/features/mcp/components/AgentConnections";
import { ConnectAgentPanel } from "~/features/mcp/components/ConnectAgentPanel";
import { PageHeader } from "~/ui/PageHeader";

export const Route = createFileRoute("/_app/agents")({
  head: () => ({ meta: [{ title: "Agents · Soroi Deploy" }] }),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.mcp.grants.queryOptions(),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-10 sm:px-8">
      <PageHeader
        title="Agents"
        description="Let AI agents run Soroi Deploy for you over MCP. Paid and destructive changes wait for your approval."
      />
      <AgentConnections />
      <ConnectAgentPanel />
    </main>
  );
}
