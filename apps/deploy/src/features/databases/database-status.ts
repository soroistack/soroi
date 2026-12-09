import type {
  DatabaseSize,
  DatabaseStatus,
} from "~/features/databases/databases";
import type { ResourceStatus } from "~/ui/resource-status";
import { DATABASE_SIZES } from "~/features/databases/databases";

// Plain words for each database status. Degraded and failed both need the person to act.
const STATUS_VIEWS: Record<
  DatabaseStatus,
  { dot: ResourceStatus; label: string }
> = {
  available: { dot: "running", label: "Running" },
  provisioning: { dot: "starting", label: "Starting up" },
  restoring: { dot: "starting", label: "Restoring" },
  degraded: { dot: "error", label: "Needs attention" },
  failed: { dot: "error", label: "Needs attention" },
  stopped: { dot: "off", label: "Stopped" },
  deleting: { dot: "stopping", label: "Deleting" },
  deleted: { dot: "off", label: "Deleted" },
};

export function databaseStatusView(status: DatabaseStatus) {
  return STATUS_VIEWS[status];
}

export const SIZE_LABELS: Record<DatabaseSize, string> = {
  small: "Small",
  medium: "Medium",
  large: "Large",
  xlarge: "Extra large",
};

// The preset a server type belongs to, or null for a type picked by hand.
export function sizeOfServerType(serverType: string): DatabaseSize | null {
  const entry = Object.entries(DATABASE_SIZES).find(
    ([, size]) => size.serverType === serverType,
  );
  return entry ? (entry[0] as DatabaseSize) : null;
}

// "Postgres 17 · Small". Types outside the presets show their code.
export function databaseKindLabel(version: string, serverType: string) {
  const size = sizeOfServerType(serverType);
  return `Postgres ${version} · ${size ? SIZE_LABELS[size] : serverType.toUpperCase()}`;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// "2 h ago". Future times count as now, so clock skew never shows "in 3 s".
export function timeAgo(time: Date | string, now: Date) {
  const elapsed = now.getTime() - new Date(time).getTime();
  if (elapsed < MINUTE) return "just now";
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)} min ago`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)} h ago`;
  const days = Math.floor(elapsed / DAY);
  return days === 1 ? "1 day ago" : `${days} days ago`;
}
