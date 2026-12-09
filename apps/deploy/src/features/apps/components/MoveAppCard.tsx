import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Select } from "~/ui/Select";

// Moves the app with its database, folder and domains to another app server of the workspace.
export function MoveAppCard({ app }: { app: AppDetailData }) {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: stack } = useSuspenseQuery(trpc.apps.stack.queryOptions());
  const targets = stack.servers.filter(
    (server) =>
      server.appServer?.status === "ready" && server.id !== app.server?.id,
  );
  const [serverId, setServerId] = useState<string | null>(null);
  const change = usePlannedChange(trpc.apps, {
    onExecuted: async () => {
      await queryClient.invalidateQueries({ queryKey: trpc.apps.pathKey() });
      toast.success(
        t("apps.moveAppCard.theMoveStartedIts"),
      );
    },
  });
  const move = app.move;
  const retry = move?.status === "failed" ? move.targetServerId : null;
  const moving = move?.status === "running" || move?.status === "rolling_back";

  function plan(target: string) {
    void change.start({
      operation: "app.move",
      input: { appId: app.id, serverId: target },
    });
  }

  return (
    <Card
      title={t("apps.moveAppCard.moveToAnotherServer")}
      description={
        retry
          ? t("apps.moveAppCard.moveStopped", {
              server: move?.targetServer ?? t("apps.moveAppCard.theNewServer"),
              error: move?.error ?? t("apps.moveAppCard.unknownError"),
            })
          : t("apps.moveAppCard.explain")
      }
    >
      {retry ? (
        <div className="flex justify-end">
          <Button
            variant="danger"
            loading={change.planning}
            onClick={() => plan(retry)}
          >
            {t("apps.moveAppCard.retryTheMove")}
          </Button>
        </div>
      ) : targets.length === 0 ? (
        <p className="text-fg-muted text-sm">
          {t("apps.moveAppCard.theWorkspaceHasNo")}
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Select
            className="w-64"
            placeholder={t("apps.moveAppCard.pickAServer")}
            value={serverId}
            onValueChange={setServerId}
            disabled={moving}
            items={targets.map((server) => ({
              value: server.id,
              label: server.name,
              detail: `${server.serverType.memoryGb} GB · ${server.location}`,
            }))}
          />
          <Button
            variant="danger"
            disabled={!serverId || moving}
            loading={change.planning}
            onClick={() => {
              if (serverId) plan(serverId);
            }}
          >
            {t("apps.moveAppCard.planTheMove")}
          </Button>
        </div>
      )}
      <PlanConfirmDialog
        change={change}
        confirmLabel={t("apps.moveAppCard.moveTheApp")}
        size="md"
      />
    </Card>
  );
}
