import type { GroupSummary } from "~/platform/router-types";
import { cn } from "@soroi/ui";
import { Check } from "lucide-react";

// Square toggles with a check, so a picked group reads as picked without colour alone.
export function GroupPicker({
  groups,
  picked,
  onChange,
}: {
  groups: GroupSummary[];
  picked: Set<string>;
  onChange: (next: Set<string>) => void;
}) {
  return (
    <div role="group" aria-label="Share to" className="flex flex-wrap gap-1.5">
      {groups.map((group) => {
        const on = picked.has(group.id);
        return (
          <button
            key={group.id}
            type="button"
            aria-pressed={on}
            onClick={() => {
              const next = new Set(picked);
              if (on) next.delete(group.id);
              else next.add(group.id);
              onChange(next);
            }}
            className={cn(
              "rounded-control flex h-8 cursor-pointer items-center gap-1.5 px-2.5 text-sm transition-colors",
              on
                ? "bg-accent/18 text-fg hover:bg-accent/25"
                : "bg-raised/70 text-fg-muted hover:bg-raised hover:text-fg",
            )}
          >
            <span
              className={cn(
                "rounded-chip grid size-4 place-items-center transition-colors",
                on ? "bg-accent text-accent-ink" : "bg-surface",
              )}
            >
              {on ? <Check className="size-3" strokeWidth={3} /> : null}
            </span>
            {group.name}
          </button>
        );
      })}
    </div>
  );
}
