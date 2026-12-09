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
import { useT } from "~/features/i18n/use-t";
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
  const t = useT();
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
            ? app.git?.branch
              ? t("apps.appActions.deployNewestOn", { branch: app.git.branch })
              : t("apps.appActions.deployNewest")
            : app.pendingImage
              ? t("apps.appActions.deployPending", {
                  image: app.pendingImage.image,
                })
              : canDeploy
                ? t("apps.appActions.deployTheCurrentImage")
                : t("apps.appActions.imageAppsDeployFrom")
        }
        onClick={() =>
          void deploy.start({
            operation: "app.deploy",
            input: { appId: app.id },
          })
        }
      >
        <Rocket />
        {t("apps.appActions.deploy")}
      </Button>
      <DropdownMenu
        trigger={
          <Button variant="secondary" loading={manage.planning}>
            {t("apps.appActions.manage")}
            <ChevronDown />
          </Button>
        }
        items={[
          {
            label:
              app.status === "stopped"
                ? t("apps.appActions.start")
                : t("apps.appActions.restart"),
            icon: RotateCcw,
            disabled: app.status === "new" || app.currentDeployment === null,
            onSelect: () =>
              void manage.start({
                operation: "app.restart",
                input: { appId: app.id },
              }),
          },
          {
            label: t("apps.appActions.stop"),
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
            label: t("apps.appActions.deleteApp"),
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
      <PlanConfirmDialog
        change={deploy}
        confirmLabel={t("apps.appActions.deploy")}
      />
      <PlanConfirmDialog
        change={manage}
        confirmLabel={(plan) =>
          plan.summary.startsWith("Delete")
            ? t("apps.appActions.deleteApp")
            : plan.summary.startsWith(t("apps.appActions.stop"))
              ? t("apps.appActions.stopApp")
              : t("apps.appActions.restartApp")
        }
      />
    </>
  );
}
