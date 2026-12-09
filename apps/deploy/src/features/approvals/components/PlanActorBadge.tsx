import type { StoredActor } from "~/features/operations/operations";
import { Bot, User } from "lucide-react";
import {
  planActorText,
  isAgentActor,
} from "~/features/approvals/approvals";
import { Badge } from "~/ui/Badge";
import { useT } from "~/features/i18n/use-t";

interface PlanActorBadgeProps {
  actor: StoredActor;
  agentNames: Record<string, string>;
}

export function PlanActorBadge({ actor, agentNames }: PlanActorBadgeProps) {
  const t = useT();
  const agent = isAgentActor(actor);
  const Icon = agent ? Bot : User;
  return (
    <Badge tone={agent ? "plasma" : "neutral"}>
      <Icon aria-hidden className="size-3.5" />
      {planActorText(t, actor, agentNames)}
    </Badge>
  );
}
