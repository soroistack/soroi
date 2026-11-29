import { cn } from "../theme/class-names";

// Set the size with classes, e.g. <Skeleton className="h-4 w-32" />.
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("bg-muted rounded-chip animate-pulse", className)}
    />
  );
}
