import type { DeploymentStatus } from "~/features/apps/apps";
import {
  DEPLOYMENT_STATUS_VIEW,
  isDeploymentActive,
} from "~/features/apps/components/app-status";
import { Badge } from "~/ui/Badge";
import { cn } from "~/ui/class-names";
import { useT } from "~/features/i18n/use-t";

export function DeploymentBadge({ status }: { status: DeploymentStatus }) {
  const t = useT();
  const view = DEPLOYMENT_STATUS_VIEW[status];
  return (
    <Badge tone={view.tone}>
      {isDeploymentActive(status) ? (
        <span
          aria-hidden
          className={cn(
            "size-1.5 rounded-full bg-current",
            status === "queued" ? "opacity-60" : "status-pulse-fast",
          )}
        />
      ) : null}
      {t(view.labelKey)}
    </Badge>
  );
}
