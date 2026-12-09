import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import { useQueryClient } from "@tanstack/react-query";
import { useSubscription } from "@trpc/tanstack-react-query";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { ProgressBar } from "~/ui/ProgressBar";

// The app's move above the tabs: live while it runs, then how it ended.
export function MoveProgress({ app }: { app: AppDetailData }) {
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
  const route = `from ${move.sourceServer} to ${move.targetServer}`;
  switch (move.status) {
    case "running":
      return (
        <div className="border-line-strong bg-raised/60 rounded-control flex flex-col gap-2 border px-4 py-3">
          <p className="text-fg text-sm">
            Moving {route}. Step {move.step} of {move.steps}: {move.phaseLabel}
          </p>
          <ProgressBar
            label="Move progress"
            value={((move.step - 1) / move.steps) * 100}
          />
        </div>
      );
    case "rolling_back":
      return (
        <Alert>
          The move {route} failed: {move.error}. {move.phaseLabel}.
        </Alert>
      );
    case "failed":
      return (
        <Alert>
          The move {route} stopped: {move.error}. Retry it in Settings.
        </Alert>
      );
    case "rolled_back":
      return (
        <Alert>
          The move {route} failed and was undone: {move.error}. The app runs on{" "}
          {move.sourceServer} again.
        </Alert>
      );
    case "done":
      return (
        <Alert tone="info">
          The app moved {route}. Domains with your own DNS need their A record
          pointed at the new server; the Domains tab shows when they reach it.
        </Alert>
      );
  }
}
