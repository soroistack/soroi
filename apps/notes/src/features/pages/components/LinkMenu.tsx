import type { LinkCandidate } from "~/features/pages/link-candidates";
import { FileText, Plus } from "lucide-react";
import { pageTitle } from "~/features/pages/page-cache";
import { cn } from "~/ui/class-names";

export function LinkMenu({
  items,
  index,
  onPick,
}: {
  items: LinkCandidate[];
  index: number;
  onPick: (item: LinkCandidate) => void;
}) {
  return (
    <div className="rounded-control border-line-strong bg-surface shadow-menu animate-pop-in z-50 flex w-72 flex-col border p-1">
      {items.length === 0 ? (
        <p className="text-fg-subtle px-2.5 py-1.5 text-sm">
          Type a page title
        </p>
      ) : (
        items.map((item, i) => (
          <button
            key={item.kind === "page" ? item.id : "create"}
            type="button"
            // mousedown keeps the editor focused, so the [[ text stays selected.
            onMouseDown={(event) => {
              event.preventDefault();
              onPick(item);
            }}
            className={cn(
              "rounded-chip flex cursor-pointer items-center gap-2 px-2.5 py-1.5 text-left text-sm",
              i === index && "bg-raised",
            )}
          >
            {item.kind === "page" ? (
              <FileText className="text-fg-subtle size-3.5 shrink-0" />
            ) : (
              <Plus className="text-accent size-3.5 shrink-0" />
            )}
            <span className="truncate">
              {item.kind === "page"
                ? pageTitle(item.title)
                : `Create “${item.title}”`}
            </span>
          </button>
        ))
      )}
    </div>
  );
}
