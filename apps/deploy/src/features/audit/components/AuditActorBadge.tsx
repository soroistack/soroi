import type { AuditActorType } from "~/features/audit/audit";
import { Bot, Cpu, Headset, Sparkles, User } from "lucide-react";
import { useT } from "~/features/i18n/use-t";
import { Badge } from "~/ui/Badge";

interface AuditActorBadgeProps {
  type: AuditActorType;
  name: string | null;
  // The agent's name, e.g. Claude Code.
  agentName: string | null;
}

export function AuditActorBadge({
  type,
  name,
  agentName,
}: AuditActorBadgeProps) {
  const t = useT();
  switch (type) {
    case "mcp":
      return (
        <Badge tone="plasma">
          <Bot aria-hidden className="size-3.5" />
          {agentName ?? "Agent"} {t("audit.auditActorBadge.viaMcp")}
          {name ? (
            <span className="text-fg-muted">
              {t("audit.auditActorBadge.for", { name })}
            </span>
          ) : null}
        </Badge>
      );
    case "assistant":
      return (
        <Badge tone="plasma">
          <Sparkles aria-hidden className="size-3.5" />
          {t("audit.auditActorBadge.assistant")}
          {name ? (
            <span className="text-fg-muted">
              {t("audit.auditActorBadge.for", { name })}
            </span>
          ) : null}
        </Badge>
      );
    case "operator":
      return (
        <Badge tone="flare">
          <Headset aria-hidden className="size-3.5" />
          {t("audit.auditActorBadge.operator")}
          {name ? ` ${name}` : ""}
        </Badge>
      );
    case "system":
      return (
        <Badge>
          <Cpu aria-hidden className="size-3.5" />
          {t("audit.auditActorBadge.soroiDeploy")}
        </Badge>
      );
    case "user":
      return (
        <Badge>
          <User aria-hidden className="size-3.5" />
          {name ?? t("audit.auditActorBadge.deletedUser")}
        </Badge>
      );
  }
}
