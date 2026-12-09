import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Select } from "~/ui/Select";

// Moves the app with its database, folder and domains to another app server of the workspace.
export function MoveAppCard({ app }: { app: AppDetailData }) {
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
        "The move started. Its progress shows at the top of the page.",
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
      title="Move to another server"
      description={
        retry
          ? `The move to ${move?.targetServer ?? "the new server"} stopped: ${move?.error ?? "unknown error"}`
          : "Soroi Deploy copies the database and the persistent folder, starts the same version on the new server and moves the domains. Apps with data are down for a few minutes."
      }
    >
      {retry ? (
        <div className="flex justify-end">
          <Button
            variant="danger"
            loading={change.planning}
            onClick={() => plan(retry)}
          >
            Retry the move
          </Button>
        </div>
      ) : targets.length === 0 ? (
        <p className="text-fg-muted text-sm">
          The workspace has no other ready app server. Launch one first.
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Select
            className="w-64"
            placeholder="Pick a server"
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
            Plan the move
          </Button>
        </div>
      )}
      <PlanConfirmDialog
        change={change}
        confirmLabel="Move the app"
        size="md"
      />
    </Card>
  );
}
