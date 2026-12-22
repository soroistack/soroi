import type { SkippedItem } from "./import-plan";
import { plural } from "./import-plan";

const MAX_LISTED = 200;

export function SkippedList({ items }: { items: SkippedItem[] }) {
  if (items.length === 0) return null;
  return (
    <details className="text-sm" open={items.length <= 10}>
      <summary className="text-fg cursor-pointer font-medium">
        {plural(items.length, "item")} skipped
      </summary>
      <ul className="text-fg-muted mt-2 flex max-h-80 flex-col gap-1 overflow-y-auto">
        {items.slice(0, MAX_LISTED).map((item, index) => (
          <li key={index} className="flex flex-wrap gap-x-2">
            <span className="text-fg min-w-0 break-all">{item.name}</span>
            <span>{item.reason}</span>
          </li>
        ))}
        {items.length > MAX_LISTED ? (
          <li>and {items.length - MAX_LISTED} more</li>
        ) : null}
      </ul>
    </details>
  );
}
