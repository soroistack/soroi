import type { Platform } from "~/features/platforms/platform";
import { cn } from "@soroi/ui";
import { platformName } from "~/features/platforms/platform";

export function PlatformMark({
  platform,
  className,
}: {
  platform: Platform;
  className?: string;
}) {
  return (
    <span
      title={platformName[platform]}
      className={cn(
        "rounded-chip text-2xs grid size-5 shrink-0 place-items-center font-semibold text-white",
        platform === "google" ? "bg-google" : "bg-meta",
        className,
      )}
    >
      {platform === "google" ? "G" : "M"}
    </span>
  );
}
