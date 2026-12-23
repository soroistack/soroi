import { Link, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { revokeAgent } from "~/features/mcp/functions";
import { AgentRow } from "~/features/security/components/AgentRow";
import { buttonVariants } from "~/ui/button-variants";
import { Section } from "~/ui/Section";

type Agent = Parameters<typeof AgentRow>[0]["agent"];

export function AgentsSection({
  agents,
  now,
}: {
  agents: Agent[];
  now: Date;
}) {
  const router = useRouter();

  async function revoke(id: string) {
    const result = await revokeAgent({ data: { id } });
    if (!result.ok) return void toast.error("Could not disconnect it");
    toast.success("Disconnected. It must connect again to work.");
    await router.invalidate();
  }

  return (
    <Section
      title="Connected agents"
      description="AI agents that work in your Soroi apps over MCP. Disconnecting one ends its access at once."
      actions={
        <Link to="/agents" className={buttonVariants({ size: "sm" })}>
          Change access
        </Link>
      }
    >
      {agents.length > 0 ? (
        <ul className="divide-line flex flex-col divide-y">
          {agents.map((agent) => (
            <AgentRow
              key={agent.id}
              agent={agent}
              now={now}
              onRevoke={revoke}
            />
          ))}
        </ul>
      ) : (
        <p className="text-fg-muted px-5 py-4 text-sm">
          No agent is connected.
        </p>
      )}
    </Section>
  );
}
