import { formatChange } from "~/ui/format-number";
import { Icon } from "~/ui/Icon";

// The change against the week before. "New" when there was nothing before.
export function Delta({
  change,
  strong = false,
}: {
  change: number | null;
  strong?: boolean;
}) {
  if (change === null) {
    return <span className="text-accent text-sm font-medium">New</span>;
  }
  const flat = Math.round(change * 100) === 0;
  const tone = flat ? "text-fg-subtle" : change > 0 ? "text-rise" : "text-fall";
  const box = strong
    ? `rounded-chip px-1.5 ${flat ? "" : change > 0 ? "bg-rise/12" : "bg-fall/12"}`
    : "";
  return (
    <span
      className={`inline-flex items-center gap-0.5 font-mono text-sm tabular-nums ${tone} ${box}`}
    >
      {!flat && <Icon name={change > 0 ? "up" : "down"} className="size-3.5" />}
      {formatChange(change)}
    </span>
  );
}
