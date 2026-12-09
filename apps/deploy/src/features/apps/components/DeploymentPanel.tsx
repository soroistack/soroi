import type { GitProvider } from "~/features/apps/apps";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { formatDuration } from "~/features/apps/components/app-status";
import { DeployCommit } from "~/features/apps/components/DeployCommit";
import { DeployLogViewer } from "~/features/apps/components/DeployLogViewer";
import { DeploymentBadge } from "~/features/apps/components/DeploymentBadge";
import { useNow } from "~/features/databases/components/use-now";
import { useMessage } from "~/features/i18n/message-catalog";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { GlassPanel } from "~/ui/GlassPanel";
import { IconButton } from "~/ui/IconButton";

interface DeploymentPanelProps {
  deploymentId: string;
  provider: GitProvider | null;
  repo: string | null;
  onClose: () => void;
}

// One deploy: what it shipped, how it went, and its live log.
export function DeploymentPanel({
  deploymentId,
  provider,
  repo,
  onClose,
}: DeploymentPanelProps) {
  const message = useMessage();
  const format = useFormat();
  const t = useT();
  const trpc = useTRPC();
  const now = useNow();
  // client-query: the loader prefetched the open deploy. One that no longer exists shows an
  // alert here instead of an error page.
  const deployment = useQuery(
    trpc.apps.deployment.queryOptions({ id: deploymentId }),
  );
  const data = deployment.data;

  return (
    <GlassPanel brackets className="flex flex-col gap-4 p-4 sm:p-5">
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-2">
          <h2 className="text-fg flex flex-wrap items-center gap-3 text-base font-semibold">
            {data
              ? t("apps.deploymentPanel.deployNumber", {
                  number: String(data.number),
                })
              : t("apps.deploymentPanel.deploy")}
            {data ? <DeploymentBadge status={data.status} /> : null}
          </h2>
          {data ? (
            <DeployCommit
              deployment={data}
              provider={provider}
              repo={repo}
              meta={`${format.ago(data.createdAt, now)}${data.durationMs !== null ? ` · ${t("apps.deploymentPanel.took", { duration: formatDuration(data.durationMs) })}` : ""}`}
            />
          ) : null}
        </div>
        <IconButton
          label={t("apps.deploymentPanel.closeLog")}
          icon={<X />}
          onClick={onClose}
        />
      </header>
      {deployment.isError ? <Alert>{deployment.error.message}</Alert> : null}
      {data?.error ? <Alert>{message(data.error)}</Alert> : null}
      {data?.logTruncated ? (
        <p className="text-fg-subtle text-xs">
          {t("apps.deploymentPanel.thisLogWasToo")}
        </p>
      ) : null}
      <DeployLogViewer key={deploymentId} deploymentId={deploymentId} />
    </GlassPanel>
  );
}
