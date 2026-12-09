import { appDiskLine, usageBars } from "~/features/apps/components/app-status";
import { useT } from "~/features/i18n/use-t";
import { cn } from "~/ui/class-names";
import { ProgressBar } from "~/ui/ProgressBar";

interface UsageBarsProps {
  live:
    | (NonNullable<Parameters<typeof usageBars>[0]> &
        NonNullable<Parameters<typeof appDiskLine>[1]>)
    | null;
  className?: string;
}

// Live CPU, memory and disk of one app from the server agent's last heartbeat.
export function UsageBars({ live, className }: UsageBarsProps) {
  const t = useT();
  const bars = usageBars(live);
  if (!bars) {
    return (
      <p className={cn("text-fg-subtle text-xs", className)}>
        {t("apps.usageBars.noLiveNumbersYet")}
      </p>
    );
  }
  const disk = appDiskLine(t, live);
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="grid grid-cols-2 gap-3">
        <ProgressBar
          label={t("apps.usageBars.cpu")}
          showValue
          value={bars.cpuPercent}
          tone={bars.cpuPercent >= 80 ? "flare" : "ion"}
        />
        <ProgressBar
          label={t("apps.usageBars.memory")}
          showValue
          value={bars.memoryPercent}
          tone={bars.memoryPercent >= 85 ? "flare" : "ion"}
        />
      </div>
      {disk ? (
        <p className="text-fg-subtle font-mono text-xs tabular-nums">{disk}</p>
      ) : null}
    </div>
  );
}
