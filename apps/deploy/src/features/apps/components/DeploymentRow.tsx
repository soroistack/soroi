import type { GitProvider } from "~/features/apps/apps";
import type { AppDeploymentPage } from "~/features/apps/components/app-detail-types";
import { ScrollText, Undo2 } from "lucide-react";
import {
  canRollBackTo,
  formatDuration,
} from "~/features/apps/components/app-status";
import { DeployCommit } from "~/features/apps/components/DeployCommit";
import { DeploymentBadge } from "~/features/apps/components/DeploymentBadge";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";
import { Button } from "~/ui/Button";
import { cn } from "~/ui/class-names";
import { ConfirmDialog } from "~/ui/ConfirmDialog";

interface DeploymentRowProps {
  deployment: AppDeploymentPage["items"][number];
  provider: GitProvider | null;
  repo: string | null;
  currentDeploymentId: string | null;
  selected: boolean;
  now: Date;
  onOpen: () => void;
  onRollback: () => Promise<void>;
}

export function DeploymentRow({
  deployment,
  provider,
  repo,
  currentDeploymentId,
  selected,
  now,
  onOpen,
  onRollback,
}: DeploymentRowProps) {
  const format = useFormat();
  const t = useT();
  const current = deployment.id === currentDeploymentId;
  return (
    <li
      className={cn(
        "border-line grid grid-cols-[3rem_minmax(0,1fr)] items-start gap-x-3 gap-y-2 border-b px-4 py-3 last:border-b-0 sm:grid-cols-[3rem_minmax(0,1fr)_6.5rem_19rem] sm:items-center",
        selected && "bg-raised/50",
      )}
    >
      <span className="text-fg-muted pt-0.5 font-mono text-sm tabular-nums sm:pt-0">
        #{deployment.number}
      </span>
      <DeployCommit
        deployment={deployment}
        provider={provider}
        repo={repo}
        meta={format.ago(deployment.createdAt, now)}
      />
      <span className="text-fg-subtle col-start-2 font-mono text-xs tabular-nums sm:col-start-auto sm:text-right">
        {formatDuration(deployment.durationMs)}
      </span>
      <div className="col-start-2 flex flex-wrap items-center gap-2 sm:col-start-auto sm:justify-end">
        <DeploymentBadge status={deployment.status} />
        {current ? (
          <span className="text-fg-subtle text-xs">
            {t("apps.deploymentRow.runningNow")}
          </span>
        ) : null}
        <Button size="sm" variant="ghost" onClick={onOpen}>
          <ScrollText />
          {t("apps.deploymentRow.log")}
        </Button>
        {canRollBackTo(deployment, currentDeploymentId) ? (
          <ConfirmDialog
            trigger={
              <Button size="sm" variant="ghost">
                <Undo2 />
                {t("apps.deploymentRow.rollBackToThis")}
              </Button>
            }
            title={t("apps.deploymentRow.rollBackTitle", {
              number: String(deployment.number),
            })}
            description={t("apps.deploymentRow.soroiDeployRunsThis")}
            confirmLabel={t("apps.deploymentRow.rollBack")}
            onConfirm={onRollback}
          />
        ) : null}
      </div>
    </li>
  );
}
