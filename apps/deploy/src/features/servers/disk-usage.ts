import { formatMemoryGb } from "~/features/servers/format-metrics";

// Builds and new images need free space. A full disk fails every deploy on the server.
export const DISK_WARNING_PERCENT = 85;
export const DISK_DANGER_PERCENT = 95;

export type DiskTone = "ok" | "warning" | "danger";

interface DiskReport {
  diskUsedBytes?: number | null;
  diskTotalBytes?: number | null;
  diskFreeBytes?: number | null;
}

// The root disk from the agent's last report. Null before the first report.
// With the free space known, the percent matches `df`: the root-only reserve counts as full.
export function diskUsage(report: DiskReport | null | undefined) {
  const used = report?.diskUsedBytes ?? null;
  const total = report?.diskTotalBytes ?? null;
  if (used === null || total === null || total <= 0) return null;
  const free = report?.diskFreeBytes ?? Math.max(0, total - used);
  const usable = used + free;
  const percent = usable > 0 ? (used / usable) * 100 : 100;
  const tone: DiskTone =
    percent >= DISK_DANGER_PERCENT
      ? "danger"
      : percent >= DISK_WARNING_PERCENT
        ? "warning"
        : "ok";
  return {
    usedBytes: used,
    totalBytes: total,
    freeBytes: free,
    percent,
    tone,
    label: `${formatMemoryGb(used)} / ${formatMemoryGb(total)} GB`,
  };
}

export type DiskUsage = NonNullable<ReturnType<typeof diskUsage>>;
