import { cn } from "@soroi/ui";

// Spent so far (solid), what the month can still cost (faint), and the budget's end (tick)
// on one scale, so going over shows as a bar past the tick.
export function PaceBar({
  spent,
  forecast,
  budget,
  tone,
  thick = false,
}: {
  spent: number;
  forecast: number;
  budget: number;
  tone: "accent" | "google" | "meta";
  thick?: boolean;
}) {
  const scale = Math.max(budget, forecast, spent, 1);
  const pct = (value: number) => `${Math.min(100, (value / scale) * 100)}%`;
  const fill = {
    accent: "bg-accent",
    google: "bg-google",
    meta: "bg-meta",
  }[tone];
  return (
    <div
      className={cn(
        "bg-raised relative w-full overflow-hidden rounded-full",
        thick ? "h-3" : "h-1.5",
      )}
    >
      <div
        className={cn("absolute inset-y-0 left-0 opacity-30", fill)}
        style={{ width: pct(forecast) }}
      />
      <div
        className={cn("absolute inset-y-0 left-0 rounded-full", fill)}
        style={{ width: pct(spent) }}
      />
      {budget > 0 && forecast > budget ? (
        <div
          className="bg-fg absolute inset-y-0 w-0.5"
          style={{ left: pct(budget) }}
        />
      ) : null}
    </div>
  );
}
