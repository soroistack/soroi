import type { SuiteAppId } from "@soroi/suite";
import { suiteApp } from "@soroi/suite";
import { Check } from "lucide-react";
import { cn } from "~/ui/class-names";

export function UseOption({
  name,
  apps,
  picked,
  onToggle,
}: {
  name: string;
  apps: SuiteAppId[];
  picked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={picked}
      onClick={onToggle}
      className={cn(
        "rounded-panel flex w-full cursor-pointer items-center gap-4 px-4 py-3.5 text-left transition-colors",
        picked ? "bg-accent/15" : "bg-raised/50 hover:bg-raised",
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-medium">{name}</span>
        <span className="text-fg-muted text-sm">
          {apps.map((id) => suiteApp(id).name).join(", ")}
        </span>
      </span>
      <span
        aria-hidden
        className={cn(
          "grid size-5 shrink-0 place-items-center rounded-md transition-colors",
          picked ? "bg-accent text-accent-ink" : "bg-line-strong",
        )}
      >
        {picked ? <Check className="size-3.5" /> : null}
      </span>
    </button>
  );
}
