import type { Page } from "~/features/design/design";
import { useState } from "react";
import { Plus } from "lucide-react";
import { useEditorStore } from "~/features/editor/use-editor";
import { cn } from "~/ui/class-names";

export function PagesList({
  pages,
  pageId,
}: {
  pages: Page[];
  pageId: string;
}) {
  const store = useEditorStore();
  const [renaming, setRenaming] = useState<string | null>(null);
  return (
    <section className="border-line border-b py-2">
      <div className="flex h-7 items-center justify-between px-3">
        <h2 className="text-fg text-xs font-semibold">Pages</h2>
        <button
          type="button"
          aria-label="Add page"
          className="text-fg-muted hover:bg-raised hover:text-fg rounded-chip grid size-6 cursor-pointer place-items-center"
          onClick={() => {
            const id = crypto.randomUUID();
            store.apply([
              { op: "createPage", id, name: `Page ${pages.length + 1}` },
            ]);
            store.set({ pageId: id, selection: [] });
          }}
        >
          <Plus className="size-3.5" />
        </button>
      </div>
      <ul>
        {pages.map((page) => (
          <li key={page.id}>
            {renaming === page.id ? (
              <div className="px-2">
                <input
                  autoFocus
                  defaultValue={page.name}
                  aria-label="Page name"
                  className="bg-surface border-select h-7 w-full rounded-sm border px-2 text-xs outline-none"
                  onBlur={(event) => {
                    setRenaming(null);
                    const name = event.currentTarget.value.trim();
                    if (name && name !== page.name)
                      store.apply([{ op: "renamePage", id: page.id, name }]);
                  }}
                  onKeyDown={(event) => {
                    event.stopPropagation();
                    if (event.key === "Enter") event.currentTarget.blur();
                    if (event.key === "Escape") setRenaming(null);
                  }}
                />
              </div>
            ) : (
              <button
                type="button"
                className={cn(
                  "flex h-7 w-full cursor-pointer items-center px-3 text-left text-xs",
                  page.id === pageId
                    ? "text-fg font-medium"
                    : "text-fg-muted hover:bg-raised/70",
                )}
                onClick={() => store.set({ pageId: page.id, selection: [] })}
                onDoubleClick={() => setRenaming(page.id)}
              >
                {page.name}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
