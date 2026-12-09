import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import { useQueryClient } from "@tanstack/react-query";
import { useSubscription } from "@trpc/tanstack-react-query";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { ProgressBar } from "~/ui/ProgressBar";

// The app's move above the tabs: live while it runs, then how it ended.
export function MoveProgress({ app }: { app: AppDetailData }) {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const move = app.move;
  const running = move?.status === "running" || move?.status === "rolling_back";
  useSubscription(
    trpc.apps.watchMove.subscriptionOptions(
      { appId: app.id },
      {
        enabled: running,
        onData: (event) => {
          const view = event.data;
          queryClient.setQueryData(
            trpc.apps.get.queryKey({ id: app.id }),
            (previous) => (previous ? { ...previous, move: view } : previous),
          );
          if (view?.status !== "running" && view?.status !== "rolling_back") {
            // The server, deploys and domains changed with the move.
            void queryClient.invalidateQueries({
              queryKey: trpc.apps.pathKey(),
            });
          }
        },
      },
    ),
  );
  if (!move) return null;
  const route = { source: move.sourceServer, target: move.targetServer };
  switch (move.status) {
    case "running":
      return (
        <div className="border-line-strong bg-raised/60 rounded-control flex flex-col gap-2 border px-4 py-3">
          <p className="text-fg text-sm">
            {t("apps.moveProgress.movingStepOf", {
              ...route,
              step: move.step,
              steps: move.steps,
              phaseLabel: move.phaseLabel,
            })}
          </p>
          <ProgressBar
            label={t("apps.moveProgress.moveProgress")}
            value={((move.step - 1) / move.steps) * 100}
          />
        </div>
      );
    case "rolling_back":
      return (
        <Alert>
          {t("apps.moveProgress.theMoveFailed", {
            ...route,
            error: move.error,
            phaseLabel: move.phaseLabel,
          })}
        </Alert>
      );
    case "failed":
      return (
        <Alert>
          {t("apps.moveProgress.theMoveStoppedRetry", {
            ...route,
            error: move.error,
          })}
        </Alert>
      );
    case "rolled_back":
      return (
        <Alert>
          {t("apps.moveProgress.theMoveFailedAnd", {
            ...route,
            error: move.error,
            sourceServer: move.sourceServer,
          })}
        </Alert>
      );
    case "done":
      return (
        <Alert tone="info">
          {t("apps.moveProgress.theAppMovedDomains", route)}
        </Alert>
      );
  }
}
