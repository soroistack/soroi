import type { SuiteLink } from "@soroi/suite";
import { Pin } from "lucide-react";
import { cn } from "~/ui/class-names";

export function PinToggle({
  link,
  pinned,
  onToggle,
}: {
  link: SuiteLink;
  pinned: boolean;
  onToggle: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={pinned}
        aria-label={`Pin ${link.name}`}
        onClick={onToggle}
        className={cn(
          "rounded-control flex w-full cursor-pointer items-center gap-2.5 px-2.5 py-2 text-left text-sm transition-colors",
          pinned
            ? "bg-raised text-fg"
            : "text-fg-muted hover:bg-raised/50 hover:text-fg",
        )}
      >
        <img src={link.logo} alt="" className="size-6 shrink-0 rounded-md" />
        <span className="min-w-0 flex-1 truncate">
          {link.name.replace(/^Soroi /, "")}
        </span>
        <Pin
          className={cn(
            "size-3.5 shrink-0 transition-opacity",
            pinned ? "text-accent fill-current" : "opacity-30",
          )}
        />
      </button>
    </li>
  );
}
