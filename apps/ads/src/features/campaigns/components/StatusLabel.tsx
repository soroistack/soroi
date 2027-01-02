import type { CampaignStatus } from "~/features/platforms/platform";
import { cn } from "@soroi/ui";

export function StatusLabel({
  status,
  ended = false,
}: {
  status: CampaignStatus;
  ended?: boolean;
}) {
  const running = status === "active" && !ended;
  return (
    <span className="text-fg-muted inline-flex items-center gap-1.5 text-sm">
      <span
        className={cn(
          "size-2 rounded-full",
          running ? "bg-good" : "bg-fg-subtle/50",
        )}
      />
      {ended ? "Ended" : running ? "Running" : "Paused"}
    </span>
  );
}
