import { cn } from "~/ui/class-names";

// Only for client-only live data (metrics streams, action progress). Never for page data.
export function Skeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("shimmer rounded-control", className)} />
  );
}
