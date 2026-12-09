import type { DiskUsage } from "~/features/servers/disk-usage";
import { useT } from "~/features/i18n/use-t";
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
  const t = useT();
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <ProgressBar
        label={t("servers.diskUsageBar.diskUsed")}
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
        {t("servers.diskUsageBar.gbFree", {
          label: usage.label,
          memoryGb: formatMemoryGb(usage.freeBytes),
        })}
      </p>
      {usage.tone === "ok" ? null : (
        <p className={cn("text-xs", DISK_TONE_TEXT[usage.tone])}>
          {usage.tone === "danger"
            ? t("servers.diskUsageBar.theDiskIsAlmost")
            : t("servers.diskUsageBar.theDiskIsFilling")}{" "}
          {t("servers.diskUsageBar.buildsFailWhenNo")}
        </p>
      )}
    </div>
  );
}
