import type { SpacingUse } from "~/features/overview/overview";
import { Link } from "@tanstack/react-router";
import { spacingStep } from "~/features/codegen/tailwind-scale";
import { cn } from "~/ui/class-names";

// Gap and padding values with the Tailwind step each one becomes.
export function SpacingOverview({
  slug,
  scale,
}: {
  slug: string;
  scale: SpacingUse[];
}) {
  if (scale.length === 0)
    return <p className="text-fg-muted text-sm">No auto layout yet.</p>;
  const max = Math.max(...scale.map((item) => item.value));
  return (
    <ul className="border-line bg-surface divide-line divide-y rounded-2xl border">
      {scale.map((item) => (
        <li key={item.value} className="flex items-center gap-4 px-4 py-2.5">
          <span className="text-fg w-12 shrink-0 font-mono text-sm tabular-nums">
            {item.value}
          </span>
          <span className="flex min-w-0 flex-1 items-center">
            <span
              className={cn(
                "h-3 rounded-sm",
                item.onGrid ? "bg-select/40" : "bg-warn/60",
              )}
              style={{ width: `${Math.max(4, (item.value / max) * 100)}%` }}
            />
          </span>
          <code className="text-fg-muted w-20 shrink-0 font-mono text-xs">
            p-{spacingStep(item.value)}
          </code>
          <span className="text-fg-subtle text-caption w-16 shrink-0 text-right tabular-nums">
            {item.uses === 1 ? "1 use" : `${item.uses} uses`}
          </span>
          {item.onGrid ? (
            <span className="w-24 shrink-0" />
          ) : (
            <Link
              to="/p/$project"
              params={{ project: slug }}
              search={{ node: item.exampleId }}
              className="text-warn text-caption w-24 shrink-0 text-right hover:underline"
            >
              Off the 4px grid
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
