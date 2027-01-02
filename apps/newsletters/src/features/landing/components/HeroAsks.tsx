import { cn } from "@soroi/ui";
import { demoAsks } from "~/features/landing/hero-script";

export function HeroAsks({
  chosen,
  onChoose,
}: {
  chosen: string;
  onChoose: (id: string) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-fg-muted text-sm">You ask your agent</p>
      {demoAsks.map(({ id, ask }) => (
        <button
          key={id}
          type="button"
          data-ask={id}
          aria-pressed={id === chosen}
          onClick={() => onChoose(id)}
          className={cn(
            "rounded-panel cursor-pointer px-4 py-3 text-left transition-colors duration-150",
            id === chosen
              ? "bg-accent text-accent-ink"
              : "bg-accent/10 hover:bg-accent/20",
          )}
        >
          {ask}
        </button>
      ))}
    </div>
  );
}
