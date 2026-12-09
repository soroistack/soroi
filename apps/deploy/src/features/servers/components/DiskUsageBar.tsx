import type { DiskUsage } from "~/features/servers/disk-usage";
import { formatMemoryGb } from "~/features/servers/format-metrics";
import { cn } from "~/ui/class-names";
import { ProgressBar } from "~/ui/ProgressBar";

export const DISK_TONE_BAR = {
  ok: "ion",
  warning: "flare",
  danger: "danger",
} as const;

export const DISK_TONE_TEXT = {
  ok: "text-fg-subtle",
  warning: "text-flare",
  danger: "text-danger",
} as const;

interface DiskUsageBarProps {
  usage: DiskUsage;
  className?: string;
}

export function DiskUsageBar({ usage, className }: DiskUsageBarProps) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <ProgressBar
        label="Disk used"
        showValue
        value={usage.percent}
        tone={DISK_TONE_BAR[usage.tone]}
      />
      <p
        className={cn(
          "font-mono text-xs tabular-nums",
          DISK_TONE_TEXT[usage.tone],
        )}
      >
        {usage.label} · {formatMemoryGb(usage.freeBytes)} GB free
      </p>
      {usage.tone === "ok" ? null : (
        <p className={cn("text-xs", DISK_TONE_TEXT[usage.tone])}>
          {usage.tone === "danger"
            ? "The disk is almost full."
            : "The disk is filling up."}{" "}
          Builds fail when no space is left. Remove apps you do not use, or
          resize the server with a bigger disk.
        </p>
      )}
    </div>
  );
}
