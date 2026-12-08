import type { CampaignStatus } from "~/features/platforms/platform";
import { cn } from "@soroi/ui";

export function StatusLabel({ status }: { status: CampaignStatus }) {
  return (
    <span className="text-fg-muted inline-flex items-center gap-1.5 text-sm">
      <span
        className={cn(
          "size-2 rounded-full",
          status === "active" ? "bg-good" : "bg-fg-subtle/50",
        )}
      />
      {status === "active" ? "Running" : "Paused"}
    </span>
  );
}
