import { cn } from "@soroi/ui";

// Small bars, one per day. Today is still running, so the last bar is faint. A day without a
// value (no results for a cost per result) stays empty.
export function Sparkline({
  values,
  tone = "muted",
}: {
  values: (number | null)[];
  tone?: "accent" | "muted";
}) {
  const top = Math.max(...values.map((value) => value ?? 0), 1);
  return (
    <div aria-hidden className="flex h-10 items-end gap-px">
      {values.map((value, i) => (
        <div
          key={i}
          className={cn(
            "flex-1 rounded-t-xs",
            tone === "accent" ? "bg-accent/70" : "bg-fg-subtle/40",
            i === values.length - 1 && "opacity-40",
            !value && "bg-transparent",
          )}
          style={{ height: value ? `${Math.max((value / top) * 100, 4)}%` : 0 }}
        />
      ))}
    </div>
  );
}
