import type { Ref } from "react";
import type { ResourceStatus } from "~/ui/resource-status";
import { cn } from "~/ui/class-names";
import { StatusDot } from "~/ui/StatusDot";

export interface OrbitTooltipContent {
  kind: string;
  name: string;
  status?: ResourceStatus;
  statusLabel?: string;
  detail: string;
  // Extra mono lines, e.g. an app's domains.
  lines?: string[];
}

interface OrbitTooltipProps {
  content: OrbitTooltipContent;
  x: number;
  y: number;
  // Near the top edge the tooltip opens below its target.
  below: boolean;
  ref?: Ref<HTMLDivElement>;
}

// Follows the thing it names. The map moves it directly for moons, without re-rendering.
export function OrbitTooltip({ content, x, y, below, ref }: OrbitTooltipProps) {
  return (
    <div
      ref={ref}
      role="tooltip"
      style={{ transform: `translate(${x}px, ${y}px)` }}
      className="pointer-events-none absolute top-0 left-0 z-10 will-change-transform"
    >
      <div
        className={cn(
          "border-line-strong bg-surface-solid rounded-control flex min-w-36 -translate-x-1/2 flex-col gap-1 border px-3 py-2 shadow-lg",
          below ? "translate-y-7" : "-translate-y-[calc(100%+14px)]",
        )}
      >
        <span className="text-fg-subtle text-[0.6875rem]">{content.kind}</span>
        <span className="text-fg text-sm font-medium whitespace-nowrap">
          {content.name}
        </span>
        {content.status ? (
          <StatusDot
            status={content.status}
            label={content.statusLabel}
            className="text-xs"
          />
        ) : null}
        <span className="text-fg-muted font-mono text-[0.6875rem] whitespace-nowrap tabular-nums">
          {content.detail}
        </span>
        {content.lines?.map((line) => (
          <span
            key={line}
            className="text-fg-muted font-mono text-[0.6875rem] whitespace-nowrap"
          >
            {line}
          </span>
        ))}
      </div>
    </div>
  );
}
