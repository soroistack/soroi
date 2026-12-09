import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { planCostText } from "~/features/approvals/approvals";
import { ApprovalActions } from "~/features/approvals/components/ApprovalActions";
import { ExpiryCountdown } from "~/features/approvals/components/ExpiryCountdown";
import { PlanActorBadge } from "~/features/approvals/components/PlanActorBadge";
import { PlanStatusBadge } from "~/features/approvals/components/PlanStatusBadge";
import { useMessage } from "~/features/i18n/message-catalog";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";
import { ActionProgress } from "~/features/operations/components/ActionProgress";
import { PlanEffects } from "~/features/operations/components/PlanEffects";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Badge } from "~/ui/Badge";
import { Card } from "~/ui/Card";
import { PageHeader } from "~/ui/PageHeader";

export function ApprovalDetail({ planId }: { planId: string }) {
  const message = useMessage();
  const format = useFormat();
  const t = useT();
  const trpc = useTRPC();
  const { data: plan } = useSuspenseQuery(
    trpc.operations.get.queryOptions({ planId }),
  );
  const { data: agentNames } = useSuspenseQuery(
    trpc.mcp.agentNames.queryOptions(),
  );
  const open = plan.status === "pending" || plan.status === "approved";
  const started =
    plan.status === "executing" ||
    plan.status === "executed" ||
    plan.status === "failed";

  return (
    <div className="flex flex-col gap-8">
      <Link
        to="/approvals"
        className="text-fg-muted hover:text-fg inline-flex items-center gap-1.5 self-start text-sm"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {t("approvals.approvalDetail.approvals")}
      </Link>
      <PageHeader
        title={plan.summary}
        meta={plan.id}
        actions={<ApprovalActions plan={plan} />}
      />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <PlanStatusBadge status={plan.status} />
        <PlanActorBadge actor={plan.actor} agentNames={agentNames} />
        {plan.destructive ? (
          <Badge tone="danger">
            {t("approvals.approvalDetail.destructive")}
          </Badge>
        ) : null}
        {plan.paid ? (
          <Badge tone="flare">{t("approvals.approvalDetail.paid")}</Badge>
        ) : null}
        <span className="text-fg-muted">
          {open ? (
            <ExpiryCountdown expiresAt={plan.expiresAt} />
          ) : (
            t("approvals.approvalDetail.planned", {
              date: format.utc(plan.createdAt),
            })
          )}
        </span>
      </div>
      {plan.error ? <Alert>{message(plan.error)}</Alert> : null}
      <Card
        brackets
        title={t("approvals.approvalDetail.whatHappens")}
        description={t("approvals.approvalDetail.exactlyTheseChangesRun")}
      >
        {plan.steps ? (
          <PlanEffects plan={plan} />
        ) : (
          <ul className="flex flex-col gap-2">
            {plan.effects.map((effect) => (
              <li
                key={effect}
                className="border-line bg-raised/40 rounded-control text-fg border px-3 py-2.5 text-sm"
              >
                {effect}
              </li>
            ))}
          </ul>
        )}
      </Card>
      {plan.steps && started ? (
        <Card
          title={t("approvals.approvalDetail.steps")}
          description={t("approvals.approvalDetail.eachStepSStatus")}
        >
          <ActionProgress planId={plan.id} />
        </Card>
      ) : null}
      <Card
        title={
          plan.cost.oneOffCents ? "Cost" : t("approvals.detail.monthlyCost")
        }
      >
        {plan.cost.lines.length > 0 ? (
          <dl className="flex flex-col gap-2 text-sm">
            {plan.cost.lines.map((line) => (
              <div key={line.label} className="flex justify-between gap-4">
                <dt className="text-fg-muted">{line.label}</dt>
                <dd className="text-fg font-mono tabular-nums">
                  {line.oneOffCents
                    ? planCostText(t, format, line)
                    : format.money(line.monthlyCents)}
                </dd>
              </div>
            ))}
            <div className="border-line flex justify-between gap-4 border-t pt-2">
              <dt className="text-fg font-medium">
                {t("approvals.approvalDetail.total")}
              </dt>
              <dd className="text-fg font-mono font-medium tabular-nums">
                {planCostText(t, format, plan.cost)}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="text-fg-muted text-sm">
            {t("approvals.approvalDetail.thisChangeIsFree")}
          </p>
        )}
        {!plan.checks.quota.ok ? (
          <Alert>{message(plan.checks.quota.reason)}</Alert>
        ) : null}
        {!plan.checks.spendCap.ok ? (
          <Alert>{message(plan.checks.spendCap.reason)}</Alert>
        ) : null}
      </Card>
    </div>
  );
}
