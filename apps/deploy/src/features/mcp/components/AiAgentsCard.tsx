import { aiAgentsUrl } from "~/features/mcp/mcp";
import { buttonVariants } from "~/ui/button-variants";
import { Card } from "~/ui/Card";

export function AiAgentsCard() {
  return (
    <Card
      title="AI agents"
      description="Agents such as Claude Code connect to all Soroi apps at once. Paid and destructive changes wait for your approval here. Connect an agent and choose what it may do in Soroi Account."
    >
      <a
        href={aiAgentsUrl()}
        className={buttonVariants({ className: "self-start" })}
      >
        AI agents
      </a>
    </Card>
  );
}
