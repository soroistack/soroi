import type { Scope } from "~/features/mcp/mcp";
import { SCOPES } from "~/features/mcp/mcp";
import { cn } from "~/ui/class-names";

export function ScopePicker({
  value,
  onChange,
}: {
  value: Scope;
  onChange: (scope: Scope) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">Scope</legend>
      <div className="grid gap-1.5 sm:grid-cols-3">
        {SCOPES.map((scope) => (
          <label
            key={scope.id}
            className={cn(
              "rounded-control flex cursor-pointer flex-col gap-0.5 px-3 py-2.5 transition-colors select-none",
              "has-focus-visible:ring-accent/60 has-focus-visible:ring-2",
              value === scope.id
                ? "bg-accent text-accent-ink"
                : "bg-raised/50 text-fg hover:bg-raised",
            )}
          >
            <input
              type="radio"
              name="scope"
              value={scope.id}
              checked={value === scope.id}
              onChange={() => onChange(scope.id)}
              className="sr-only"
            />
            <span className="text-sm font-medium">{scope.label}</span>
            <span
              className={cn(
                "text-caption",
                value === scope.id ? "opacity-80" : "text-fg-muted",
              )}
            >
              {scope.description}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
