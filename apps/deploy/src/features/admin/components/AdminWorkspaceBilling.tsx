import { useSuspenseQuery } from "@tanstack/react-query";
import { AdminQuotaOverrideForm } from "~/features/admin/components/AdminQuotaOverrideForm";
import { AdminSpendLimitsForm } from "~/features/admin/components/AdminSpendLimitsForm";
import { Can } from "~/features/admin/components/Can";
import { QUOTA_COUNTERS, QUOTA_LABELS } from "~/features/billing/billing";
import { formatCents } from "~/features/billing/format-money";
import { UNPAID_STAGE_LABELS } from "~/features/billing/unpaid-stage";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { Card } from "~/ui/Card";

export function AdminWorkspaceBilling({
  workspaceId,
}: {
  workspaceId: string;
}) {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.admin.workspaces.billing.queryOptions({ workspaceId }),
  );
  const { quotas } = data;

  return (
    <Card
      title="Billing and limits"
      description={`Card ${data.cardStatus}. Projected this month ${formatCents(data.projectedMonthCents)} of a ${formatCents(data.spendCapCents)} cap (ceiling ${formatCents(data.capCeilingCents)}).`}
      actions={
        <Badge
          tone={
            data.unpaidStage === "none"
              ? "ion"
              : data.unpaidStage === "past_due" ||
                  data.unpaidStage === "blocked"
                ? "flare"
                : "danger"
          }
        >
          {UNPAID_STAGE_LABELS[data.unpaidStage]}
        </Badge>
      }
    >
      {data.pastDueSince ? (
        <p className="text-fg-muted text-sm">
          Past due since{" "}
          <span className="font-mono">
            {data.pastDueSince.toISOString().slice(0, 10)}
          </span>
          .
        </p>
      ) : null}
      <ul className="divide-line flex flex-col divide-y text-sm">
        {QUOTA_COUNTERS.map((counter) => (
          <li key={counter} className="flex justify-between gap-3 py-2">
            <span className="text-fg-muted">{QUOTA_LABELS[counter]}</span>
            <span className="font-mono tabular-nums">
              {quotas.used[counter]} / {quotas.limits[counter]}
              {quotas.override?.[counter] != null ? " (override)" : ""}
            </span>
          </li>
        ))}
        <li className="flex justify-between gap-3 py-2">
          <span className="text-fg-muted">{QUOTA_LABELS.dedicatedCpu}</span>
          <span>{quotas.limits.dedicatedCpu ? "Allowed" : "Not allowed"}</span>
        </li>
      </ul>
      <p className="text-fg-subtle text-[0.8125rem]">
        Tier:{" "}
        {quotas.tier === "starter" ? "starter" : "after first paid invoice"}.
      </p>
      <Can permission="quotas.manage">
        <AdminSpendLimitsForm
          workspaceId={workspaceId}
          spendCapCents={data.spendCapCents}
          capCeilingCents={data.capCeilingCents}
        />
        <AdminQuotaOverrideForm
          workspaceId={workspaceId}
          override={quotas.override}
          limits={quotas.limits}
        />
      </Can>
    </Card>
  );
}
