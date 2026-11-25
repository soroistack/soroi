import { appDiskLine, usageBars } from "~/features/apps/components/app-status";
import { cn } from "~/ui/class-names";
import { ProgressBar } from "~/ui/ProgressBar";

interface UsageBarsProps {
  live:
    | (NonNullable<Parameters<typeof usageBars>[0]> &
        NonNullable<Parameters<typeof appDiskLine>[0]>)
    | null;
  className?: string;
}

// Live CPU, memory and disk of one app from the server agent's last heartbeat.
export function UsageBars({ live, className }: UsageBarsProps) {
  const bars = usageBars(live);
  if (!bars) {
    return (
      <p className={cn("text-fg-subtle text-xs", className)}>
        No live numbers yet. They come with the next heartbeat.
      </p>
    );
  }
  const disk = appDiskLine(live);
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="grid grid-cols-2 gap-3">
        <ProgressBar
          label="CPU"
          showValue
          value={bars.cpuPercent}
          tone={bars.cpuPercent >= 80 ? "flare" : "ion"}
        />
        <ProgressBar
          label="Memory"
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
