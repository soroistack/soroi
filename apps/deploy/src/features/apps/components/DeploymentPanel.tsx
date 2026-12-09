import type { GitProvider } from "~/features/apps/apps";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { formatDuration } from "~/features/apps/components/app-status";
import { DeployCommit } from "~/features/apps/components/DeployCommit";
import { DeployLogViewer } from "~/features/apps/components/DeployLogViewer";
import { DeploymentBadge } from "~/features/apps/components/DeploymentBadge";
import { useNow } from "~/features/databases/components/use-now";
import { timeAgo } from "~/features/databases/database-status";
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
            Deploy {data ? `#${data.number}` : ""}
            {data ? <DeploymentBadge status={data.status} /> : null}
          </h2>
          {data ? (
            <DeployCommit
              deployment={data}
              provider={provider}
              repo={repo}
              meta={`${timeAgo(data.createdAt, now)}${data.durationMs !== null ? ` · took ${formatDuration(data.durationMs)}` : ""}`}
            />
          ) : null}
        </div>
        <IconButton label="Close log" icon={<X />} onClick={onClose} />
      </header>
      {deployment.isError ? <Alert>{deployment.error.message}</Alert> : null}
      {data?.error ? <Alert>{data.error}</Alert> : null}
      {data?.logTruncated ? (
        <p className="text-fg-subtle text-xs">
          This log was too long. Soroi Deploy kept the start of it.
        </p>
      ) : null}
      <DeployLogViewer key={deploymentId} deploymentId={deploymentId} />
    </GlassPanel>
  );
}
