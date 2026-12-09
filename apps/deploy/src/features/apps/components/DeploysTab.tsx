import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import {
  useQueryClient,
  useSuspenseInfiniteQuery,
} from "@tanstack/react-query";
import { DEPLOYS_PAGE_SIZE } from "~/features/apps/components/app-tabs";
import { DeploymentRow } from "~/features/apps/components/DeploymentRow";
import { useNow } from "~/features/databases/components/use-now";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { GlassPanel } from "~/ui/GlassPanel";

interface DeploysTabProps {
  app: AppDetailData;
  selectedId: string | null;
  onOpen: (deploymentId: string) => void;
}

// Every deploy, newest first, with its log and a way back to any earlier one that ran.
export function DeploysTab({ app, selectedId, onOpen }: DeploysTabProps) {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const now = useNow();
  const pages = useSuspenseInfiniteQuery(
    trpc.apps.deployments.infiniteQueryOptions(
      { appId: app.id, limit: DEPLOYS_PAGE_SIZE },
      { getNextPageParam: (page) => page.nextCursor },
    ),
  );
  const rollback = usePlannedChange(trpc.apps, {
    onExecuted: async ({ result }) => {
      await queryClient.invalidateQueries({ queryKey: trpc.apps.pathKey() });
      const id =
        typeof result === "object" && result !== null
          ? (result as Record<string, unknown>).deploymentId
          : undefined;
      if (typeof id === "string") onOpen(id);
    },
  });
  const items = pages.data.pages.flatMap((page) => page.items);
  const pending = app.pendingImage ? (
    <Alert tone="info">
      {app.pendingImage.commitSha
        ? t("apps.deploysTab.ciSentCommit", {
            image: app.pendingImage.image,
            commit: app.pendingImage.commitSha.slice(0, 7),
          })
        : t("apps.deploysTab.ciSent", {
            image: app.pendingImage.image,
          })}
    </Alert>
  ) : null;

  if (items.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        {pending}
        <GlassPanel className="p-6">
          <p className="text-fg-muted text-sm">
            {app.git
              ? app.git.branch
                ? t("apps.deploysTab.noDeploysPushTo", {
                    branch: app.git.branch,
                  })
                : t("apps.deploysTab.noDeploysPush")
              : t("apps.deploysTab.noDeploysCi")}
          </p>
        </GlassPanel>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {pending}
      <GlassPanel className="overflow-hidden">
        <ol aria-label={t("apps.deploysTab.deploys")}>
          {items.map((deployment) => (
            <DeploymentRow
              key={deployment.id}
              deployment={deployment}
              provider={app.gitProvider}
              repo={app.repo}
              currentDeploymentId={app.currentDeployment?.id ?? null}
              selected={deployment.id === selectedId}
              now={now}
              onOpen={() => onOpen(deployment.id)}
              onRollback={async () => {
                await rollback.start({
                  operation: "app.rollback",
                  input: { appId: app.id, deploymentId: deployment.id },
                });
              }}
            />
          ))}
        </ol>
      </GlassPanel>
      {pages.hasNextPage ? (
        <Button
          variant="ghost"
          className="self-center"
          loading={pages.isFetchingNextPage}
          onClick={() => void pages.fetchNextPage()}
        >
          {t("apps.deploysTab.showOlderDeploys")}
        </Button>
      ) : null}
      <PlanConfirmDialog
        change={rollback}
        confirmLabel={t("apps.deploysTab.rollBack")}
      />
    </div>
  );
}
