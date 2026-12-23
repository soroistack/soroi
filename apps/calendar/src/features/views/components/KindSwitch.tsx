import { cn } from "@soroi/ui";

export type NewKind = "event" | "task";

const KINDS: NewKind[] = ["event", "task"];

export function KindSwitch({
  kind,
  onKind,
}: {
  kind: NewKind;
  onKind: (kind: NewKind) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Kind"
      className="bg-raised/70 rounded-control flex w-fit p-0.5"
    >
      {KINDS.map((item) => (
        <button
          key={item}
          type="button"
          role="tab"
          aria-selected={kind === item}
          onClick={() => onKind(item)}
          className={cn(
            "rounded-chip h-8 cursor-pointer px-4 text-sm font-medium capitalize transition-colors",
            kind === item
              ? "bg-surface text-fg shadow-sm"
              : "text-fg-subtle hover:text-fg",
          )}
        >
          {item}
        </button>
      ))}
    </div>
  );
}
