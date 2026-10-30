import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Camera, CalendarX, KeyRound, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { AccessSettingsPanel } from "~/features/storage-boxes/components/AccessSettingsPanel";
import { ChangeStorageBoxTypeDialog } from "~/features/storage-boxes/components/ChangeStorageBoxTypeDialog";
import { ConnectionDetails } from "~/features/storage-boxes/components/ConnectionDetails";
import { CreateSubaccountDialog } from "~/features/storage-boxes/components/CreateSubaccountDialog";
import { PasswordReveal } from "~/features/storage-boxes/components/PasswordReveal";
import { SnapshotList } from "~/features/storage-boxes/components/SnapshotList";
import { SnapshotPlanDialog } from "~/features/storage-boxes/components/SnapshotPlanDialog";
import { StorageBoxStatusBadge } from "~/features/storage-boxes/components/StorageBoxStatusBadge";
import { SubaccountList } from "~/features/storage-boxes/components/SubaccountList";
import { formatBytes } from "~/features/storage-boxes/storage-boxes";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";
import { ProgressBar } from "~/ui/ProgressBar";

const CONFIRM_LABELS: Record<string, string> = {
  "storage_box.delete": "Delete storage box",
  "storage_box.change_type": "Change size",
  "storage_box.reset_password": "Reset password",
  "storage_box.update_access_settings": "Turn off",
  "storage_box.delete_subaccount": "Delete sub-account",
  "storage_box.delete_snapshot": "Delete snapshot",
};

export function StorageBoxDetail({ storageBoxId }: { storageBoxId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: box } = useSuspenseQuery(
    trpc.storageBoxes.get.queryOptions({ storageBoxId }),
  );
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: trpc.storageBoxes.pathKey() });
  const change = usePlannedChange(trpc.storageBoxes, {
    onExecuted: async ({ plan }) => {
      toast.success(`${plan.summary}: done.`);
      if (plan.operation === "storage_box.delete") {
        await navigate({ to: "/storage-boxes" });
        queryClient.removeQueries({
          queryKey: trpc.storageBoxes.get.queryKey({ storageBoxId }),
        });
        await queryClient.invalidateQueries({
          queryKey: trpc.storageBoxes.list.queryKey(),
        });
        return;
      }
      await invalidate();
    },
  });
  const refresh = useMutation(
    trpc.storageBoxes.refresh.mutationOptions({
      onSuccess: invalidate,
      onError: (error) => toast.error(error.message),
    }),
  );
  const start = change.start;
  const usedPercent =
    box.sizeBytes > 0 ? (box.usage.totalBytes / box.sizeBytes) * 100 : 0;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={box.name}
        description={<StorageBoxStatusBadge status={box.status} />}
        meta={`${box.type.toUpperCase()} · ${box.location}`}
        actions={
          <>
            <Button
              variant="ghost"
              loading={refresh.isPending}
              onClick={() => refresh.mutate({ storageBoxId })}
            >
              <RefreshCw />
              Refresh
            </Button>
            <ChangeStorageBoxTypeDialog
              current={box.type}
              location={box.location}
              usedBytes={box.usage.totalBytes}
              onChange={(type) =>
                start({
                  operation: "storage_box.change_type",
                  input: { storageBoxId, type },
                })
              }
            />
            <Button
              variant="secondary"
              disabled={change.planning}
              onClick={() =>
                void start({
                  operation: "storage_box.reset_password",
                  input: { storageBoxId },
                })
              }
            >
              <KeyRound />
              Reset password
            </Button>
            <Button
              variant="danger"
              disabled={change.planning}
              onClick={() =>
                void start({
                  operation: "storage_box.delete",
                  input: { storageBoxId },
                })
              }
            >
              <Trash2 />
              Delete storage box
            </Button>
          </>
        }
      />

      {box.pendingReveals.map((pending) => (
        <PasswordReveal key={pending.id} pending={pending} />
      ))}

      <GlassPanel brackets className="flex flex-col gap-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-medium tracking-tight">
            Space
          </h2>
          <span className="font-mono text-sm tabular-nums">
            {formatBytes(box.usage.totalBytes)} of {formatBytes(box.sizeBytes)}
          </span>
        </div>
        <ProgressBar
          value={Math.min(100, usedPercent)}
          tone={
            usedPercent > 90 ? "danger" : usedPercent > 75 ? "flare" : "ion"
          }
          label="Used space"
        />
        <p className="text-fg-muted text-sm">
          Files {formatBytes(box.usage.dataBytes)} · snapshots{" "}
          {formatBytes(box.usage.snapshotBytes)}
        </p>
      </GlassPanel>

      <div className="grid gap-6 lg:grid-cols-2">
        <ConnectionDetails box={box} />
        <AccessSettingsPanel
          access={box.access}
          disabled={change.planning}
          onChange={(key, enabled) =>
            void start({
              operation: "storage_box.update_access_settings",
              input: { storageBoxId, access: { [key]: enabled } },
            })
          }
        />
      </div>

      <section
        className="flex flex-col gap-3"
        aria-labelledby="subaccounts-heading"
      >
        <div className="flex items-center justify-between gap-4">
          <h2
            id="subaccounts-heading"
            className="font-display text-lg font-medium tracking-tight"
          >
            Sub-accounts
          </h2>
          <CreateSubaccountDialog
            onCreate={(input) =>
              start({
                operation: "storage_box.create_subaccount",
                input: { storageBoxId, ...input },
              })
            }
          />
        </div>
        <SubaccountList
          subaccounts={box.subaccounts}
          disabled={change.planning}
          onDelete={(subaccountId) =>
            void start({
              operation: "storage_box.delete_subaccount",
              input: { storageBoxId, subaccountId },
            })
          }
        />
      </section>

      <section
        className="flex flex-col gap-3"
        aria-labelledby="snapshots-heading"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2
              id="snapshots-heading"
              className="font-display text-lg font-medium tracking-tight"
            >
              Snapshots
            </h2>
            <p className="text-fg-muted text-sm">
              {box.snapshotPlan
                ? `Daily at ${String(box.snapshotPlan.hour).padStart(2, "0")}:${String(box.snapshotPlan.minute).padStart(2, "0")} UTC, keeps ${box.snapshotPlan.maxSnapshots}.`
                : "No schedule."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {box.snapshotPlan ? (
              <Button
                variant="ghost"
                disabled={change.planning}
                onClick={() =>
                  void start({
                    operation: "storage_box.disable_snapshot_plan",
                    input: { storageBoxId },
                  })
                }
              >
                <CalendarX />
                Stop schedule
              </Button>
            ) : (
              <SnapshotPlanDialog
                onEnable={(input) =>
                  start({
                    operation: "storage_box.enable_snapshot_plan",
                    input: { storageBoxId, ...input },
                  })
                }
              />
            )}
            <Button
              variant="secondary"
              disabled={change.planning}
              onClick={() =>
                void start({
                  operation: "storage_box.create_snapshot",
                  input: { storageBoxId },
                })
              }
            >
              <Camera />
              Take snapshot
            </Button>
          </div>
        </div>
        <SnapshotList
          snapshots={box.snapshots}
          disabled={change.planning}
          onDelete={(snapshotId) =>
            void start({
              operation: "storage_box.delete_snapshot",
              input: { storageBoxId, snapshotId },
            })
          }
        />
      </section>

      <PlanConfirmDialog
        change={change}
        confirmLabel={(plan) => CONFIRM_LABELS[plan.operation] ?? "Save"}
      />
    </div>
  );
}
