import { usageBars } from "~/features/apps/components/app-status";
import { cn } from "~/ui/class-names";
import { ProgressBar } from "~/ui/ProgressBar";

interface UsageBarsProps {
  live: Parameters<typeof usageBars>[0];
  className?: string;
}

// Live CPU and memory of one app from the server agent's last heartbeat.
export function UsageBars({ live, className }: UsageBarsProps) {
  const bars = usageBars(live);
  if (!bars) {
    return (
      <p className={cn("text-fg-subtle text-xs", className)}>
        No live numbers yet. They come with the next heartbeat.
      </p>
    );
  }
  return (
    <div className={cn("grid grid-cols-2 gap-3", className)}>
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
  );
}
