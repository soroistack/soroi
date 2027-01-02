import type { Range } from "~/features/clock/range";
import type { ResultTile } from "~/features/results/result-tile";
import { cn } from "@soroi/ui";

const comparedWith: Record<Range, string> = {
  today: "",
  "7d": "the 7 days before",
  "30d": "the 30 days before",
  month: "last month so far",
};

// How much a number moved against the period before, green when it moved the good way.
export function ResultChange({
  tile,
  range,
}: {
  tile: ResultTile;
  range: Range;
}) {
  if (tile.now === null || !tile.before) return null;
  const change = Math.round(((tile.now - tile.before) / tile.before) * 100);
  const good =
    tile.moreIsBetter === null || change === 0
      ? null
      : change > 0 === tile.moreIsBetter;
  return (
    <p className="text-caption text-fg-subtle">
      <span
        className={cn(
          "font-medium tabular-nums",
          good === true && "text-good",
          good === false && "text-warn",
          good === null && "text-fg-muted",
        )}
      >
        {change > 0 ? "+" : ""}
        {change}%
      </span>{" "}
      vs {comparedWith[range]}
    </p>
  );
}
