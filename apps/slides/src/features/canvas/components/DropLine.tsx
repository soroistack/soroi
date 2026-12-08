import { cn } from "@soroi/ui";

// Shows where a dragged slide will land.
export function DropLine({ edge }: { edge: "top" | "bottom" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "bg-accent absolute inset-x-2 z-10 h-0.5 rounded-full",
        edge === "top" ? "-top-0.5" : "-bottom-0.5",
      )}
    />
  );
}
