import type { StoredActor } from "~/features/operations/operations";
import { Bot, User } from "lucide-react";
import {
  describePlanActor,
  isAgentActor,
} from "~/features/approvals/approvals";
import { Badge } from "~/ui/Badge";

interface PlanActorBadgeProps {
  actor: StoredActor;
  agentNames: Record<string, string>;
  personName: string | null;
}

export function PlanActorBadge({
  actor,
  agentNames,
  personName,
}: PlanActorBadgeProps) {
  const agent = isAgentActor(actor);
  const Icon = agent ? Bot : User;
  return (
    <Badge tone={agent ? "plasma" : "neutral"}>
      <Icon aria-hidden className="size-3.5" />
      {describePlanActor(actor, agentNames, personName)}
    </Badge>
  );
}
