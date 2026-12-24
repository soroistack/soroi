import { buttonVariants, cn } from "@soroi/ui";
import { Plus } from "lucide-react";
import { summer } from "~/features/landing/demo-library";
import { SelectionBar } from "~/features/media/components/SelectionBar";
import { countLabel } from "~/features/media/count-label";

const nothing = () => undefined;

// The top of the timeline. The selection bar takes its place while photos are selected.
export function HeroBar({
  sorted,
  picked,
  pressed,
}: {
  sorted: number;
  picked: number;
  pressed: boolean;
}) {
  return (
    <div className="relative h-14">
      <p className="photos-count flex h-14 items-center gap-3 px-7">
        <span className="font-display text-base font-medium tracking-tight">
          Photos
        </span>
        <span className="text-fg-muted text-sm tabular-nums">
          {sorted < summer.length
            ? `Uploading ${sorted + 1} of ${summer.length}`
            : countLabel(summer)}
        </span>
      </p>
      <div
        data-on={picked > 0 || undefined}
        className="photos-bar absolute inset-0 px-4 md:px-6"
      >
        <SelectionBar count={picked} onClear={nothing}>
          <span
            data-link="album"
            className={cn(
              buttonVariants({ size: "sm", variant: "ghost" }),
              pressed && "bg-accent/15 text-accent scale-95",
            )}
          >
            <Plus />
            Add to album
          </span>
        </SelectionBar>
      </div>
    </div>
  );
}
