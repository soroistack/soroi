import type { AuditActorType } from "~/features/audit/audit";
import { Bot, Cpu, Headset, Sparkles, User } from "lucide-react";
import { Badge } from "~/ui/Badge";

interface AuditActorBadgeProps {
  type: AuditActorType;
  name: string | null;
  // MCP grant ID to client name, from mcp.agentNames.
  agentName: string | null;
}

export function AuditActorBadge({
  type,
  name,
  agentName,
}: AuditActorBadgeProps) {
  switch (type) {
    case "mcp":
      return (
        <Badge tone="plasma">
          <Bot aria-hidden className="size-3.5" />
          {agentName ?? "Agent"} via MCP
          {name ? <span className="text-fg-muted">for {name}</span> : null}
        </Badge>
      );
    case "assistant":
      return (
        <Badge tone="plasma">
          <Sparkles aria-hidden className="size-3.5" />
          Assistant
          {name ? <span className="text-fg-muted">for {name}</span> : null}
        </Badge>
      );
    case "operator":
      return (
        <Badge tone="flare">
          <Headset aria-hidden className="size-3.5" />
          Operator{name ? ` ${name}` : ""}
        </Badge>
      );
    case "system":
      return (
        <Badge>
          <Cpu aria-hidden className="size-3.5" />
          Soroi Deploy
        </Badge>
      );
    case "user":
      return (
        <Badge>
          <User aria-hidden className="size-3.5" />
          {name ?? "Deleted user"}
        </Badge>
      );
  }
}
