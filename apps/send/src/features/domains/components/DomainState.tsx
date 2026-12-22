import { cn } from "@soroi/ui";

export function DomainState({ confirmed }: { confirmed: boolean }) {
  return (
    <span
      className={cn(
        "text-caption rounded-chip shrink-0 px-2 py-0.5 font-medium",
        confirmed ? "bg-add-bg text-add" : "bg-plasma/12 text-plasma",
      )}
    >
      {confirmed ? "Confirmed" : "Waits for DNS"}
    </span>
  );
}
