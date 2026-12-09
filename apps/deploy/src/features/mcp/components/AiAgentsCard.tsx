import { useT } from "~/features/i18n/use-t";
import { aiAgentsUrl } from "~/features/mcp/mcp";
import { buttonVariants } from "~/ui/button-variants";
import { Card } from "~/ui/Card";

export function AiAgentsCard() {
  const t = useT();
  return (
    <Card
      title={t("mcp.aiAgentsCard.aiAgents")}
      description={t("mcp.aiAgentsCard.agentsSuchAsClaude")}
    >
      <a
        href={aiAgentsUrl()}
        className={buttonVariants({ className: "self-start" })}
      >
        {t("mcp.aiAgentsCard.aiAgents")}
      </a>
    </Card>
  );
}
