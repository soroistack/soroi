import type {
  AppDatabaseStatus,
  AppPostgresStatus,
  PostgresRestoreStatus,
} from "~/features/app-databases/app-databases";
import type { ResourceStatus } from "~/ui/resource-status";

export const INSTANCE_STATUS_VIEW: Record<
  AppPostgresStatus,
  { dot: ResourceStatus; label: string }
> = {
  provisioning: { dot: "starting", label: "Starting" },
  ready: { dot: "running", label: "Running" },
  failed: { dot: "error", label: "Failed" },
  removing: { dot: "stopping", label: "Removing" },
};

export const DATABASE_STATUS_VIEW: Record<
  AppDatabaseStatus,
  { dot: ResourceStatus; label: string }
> = {
  creating: { dot: "starting", label: "Creating" },
  ready: { dot: "running", label: "Ready" },
  failed: { dot: "error", label: "Failed" },
  deleting: { dot: "stopping", label: "Deleting" },
  deleted: { dot: "off", label: "Deleted" },
};

export const RESTORE_STATUS_LABELS: Record<PostgresRestoreStatus, string> = {
  restoring: "Restoring",
  ready: "Ready to copy from",
  failed: "Failed",
  dropping: "Removing",
  dropped: "Removed",
};

// A running instance whose agent says Postgres is down shows as an error.
export function instanceView(status: AppPostgresStatus, up: boolean | null) {
  if (status === "ready" && up === false) {
    return { dot: "error" as const, label: "Not responding" };
  }
  return INSTANCE_STATUS_VIEW[status];
}
