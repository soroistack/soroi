import type { Plan } from "~/features/operations/operations";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { planCostText } from "~/features/approvals/approvals";
import { ExpiryCountdown } from "~/features/approvals/components/ExpiryCountdown";
import { PlanActorBadge } from "~/features/approvals/components/PlanActorBadge";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";
import { Badge } from "~/ui/Badge";
import { Checkbox } from "~/ui/Checkbox";
import { StatusDot } from "~/ui/StatusDot";

export function ApprovalRow({
  plan,
  agentNames,
  selected,
  onSelectedChange,
}: {
  plan: Plan;
  agentNames: Record<string, string>;
  selected: boolean;
  onSelectedChange: (selected: boolean) => void;
}) {
  const format = useFormat();
  const t = useT();
  return (
    <div className="hover:bg-raised/50 flex items-center gap-3 pl-4 transition-colors sm:pl-5">
      <Checkbox
        aria-label={t("approvals.approvalRow.select", {
          summary: plan.summary,
        })}
        checked={selected}
        onCheckedChange={(checked) => onSelectedChange(checked)}
      />
      <Link
        to="/approvals/$planId"
        params={{ planId: plan.id }}
        className="group flex min-w-0 flex-1 items-center gap-4 py-4 pr-4 sm:pr-5"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex items-start gap-2 sm:items-center">
            <StatusDot
              status="pending_approval"
              showLabel={false}
              className="mt-2 sm:mt-0"
            />
            <span className="text-fg min-w-0 font-medium break-words sm:truncate">
              {plan.summary}
            </span>
          </div>
          <div className="text-fg-muted flex flex-wrap items-center gap-2 text-sm">
            <PlanActorBadge actor={plan.actor} agentNames={agentNames} />
            {plan.destructive ? (
              <Badge tone="danger">
                {t("approvals.approvalRow.destructive")}
              </Badge>
            ) : null}
            {plan.paid ? (
              <Badge tone="flare">{t("approvals.approvalRow.paid")}</Badge>
            ) : null}
            <ExpiryCountdown expiresAt={plan.expiresAt} />
          </div>
        </div>
        <span className="text-fg shrink-0 text-right font-mono text-sm tabular-nums">
          {planCostText(t, format, plan.cost)}
        </span>
        <ChevronRight
          aria-hidden
          className="text-fg-subtle group-hover:text-fg size-4 shrink-0 transition-colors"
        />
      </Link>
    </div>
  );
}
