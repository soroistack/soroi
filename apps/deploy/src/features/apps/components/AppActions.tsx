import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  ChevronDown,
  CircleStop,
  Rocket,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { DropdownMenu } from "~/ui/DropdownMenu";

interface AppActionsProps {
  app: AppDetailData;
  onDeployStarted: (deploymentId: string) => void;
}

function deploymentIdOf(result: unknown) {
  if (typeof result !== "object" || result === null) return null;
  const id = (result as Record<string, unknown>).deploymentId;
  return typeof id === "string" ? id : null;
}

// Deploy the branch head, plus restart, stop and delete behind a menu.
export function AppActions({ app, onDeployStarted }: AppActionsProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: trpc.apps.pathKey() });
  const deploy = usePlannedChange(trpc.apps, {
    onExecuted: async ({ result }) => {
      await refresh();
      const id = deploymentIdOf(result);
      if (id) onDeployStarted(id);
    },
  });
  const manage = usePlannedChange(trpc.apps, {
    onExecuted: async ({ plan }) => {
      if (plan.summary.startsWith("Delete")) {
        await navigate({ to: "/apps" });
        await refresh();
        return;
      }
      await refresh();
    },
  });
  const gitApp = app.git !== null;
  const canDeploy =
    gitApp ||
    app.pendingImage !== null ||
    app.currentDeployment?.sourceImage != null;

  return (
    <>
      <Button
        variant="primary"
        loading={deploy.planning}
        disabled={!canDeploy}
        title={
          gitApp
            ? `Deploy the newest commit on ${app.git?.branch ?? "the branch"}`
            : app.pendingImage
              ? `Deploy ${app.pendingImage.image}, which waits for a deploy`
              : canDeploy
                ? "Deploy the current image again"
                : "Image apps deploy from CI. See the Deploy method tab."
        }
        onClick={() =>
          void deploy.start({
            operation: "app.deploy",
            input: { appId: app.id },
          })
        }
      >
        <Rocket />
        Deploy
      </Button>
      <DropdownMenu
        trigger={
          <Button variant="secondary" loading={manage.planning}>
            Manage
            <ChevronDown />
          </Button>
        }
        items={[
          {
            label: app.status === "stopped" ? "Start" : "Restart",
            icon: RotateCcw,
            disabled: app.status === "new" || app.currentDeployment === null,
            onSelect: () =>
              void manage.start({
                operation: "app.restart",
                input: { appId: app.id },
              }),
          },
          {
            label: "Stop",
            icon: CircleStop,
            disabled: app.status !== "live",
            onSelect: () =>
              void manage.start({
                operation: "app.stop",
                input: { appId: app.id },
              }),
          },
          { kind: "separator" },
          {
            label: "Delete app",
            icon: Trash2,
            tone: "danger",
            onSelect: () =>
              void manage.start({
                operation: "app.delete",
                input: { appId: app.id },
              }),
          },
        ]}
      />
      <PlanConfirmDialog change={deploy} confirmLabel="Deploy" />
      <PlanConfirmDialog
        change={manage}
        confirmLabel={(plan) =>
          plan.summary.startsWith("Delete")
            ? "Delete app"
            : plan.summary.startsWith("Stop")
              ? "Stop app"
              : "Restart app"
        }
      />
    </>
  );
}
