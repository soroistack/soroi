import type { WorkbookState } from "~/features/grid/components/use-workbook";
import { useState } from "react";
import { cn } from "@soroi/ui";
import { ChevronDown, Plus } from "lucide-react";
import { TabDialog } from "~/features/grid/components/TabDialog";

export function TabBar({
  wb,
  onOpen,
}: {
  wb: WorkbookState;
  onOpen: (tabId: string) => void;
}) {
  const [dialog, setDialog] = useState(false);
  return (
    <div className="border-line bg-canvas flex h-10 shrink-0 items-stretch overflow-x-auto border-t">
      <button
        type="button"
        aria-label="Add a tab"
        title="Add a tab (Shift+F11)"
        onClick={async () => onOpen((await wb.addTab({})).id)}
        className="text-fg-muted hover:text-fg hover:bg-raised flex w-10 shrink-0 cursor-pointer items-center justify-center transition-colors"
      >
        <Plus className="size-4" />
      </button>
      {wb.book.tabs.map((tab, index) => {
        const current = index === wb.tabIndex;
        return (
          <div
            key={tab.id}
            className={cn(
              "border-line flex shrink-0 items-center border-r text-sm",
              current
                ? "bg-surface text-fg font-medium"
                : "text-fg-muted hover:bg-raised/60",
            )}
          >
            <button
              type="button"
              onClick={() => onOpen(tab.id)}
              onDoubleClick={() => setDialog(true)}
              aria-current={current ? "page" : undefined}
              className="h-full cursor-pointer px-4"
            >
              {tab.name}
            </button>
            {current ? (
              <button
                type="button"
                aria-label={`Rename, move or delete ${tab.name}`}
                onClick={() => setDialog(true)}
                className="text-fg-subtle hover:text-fg -ml-2 h-full cursor-pointer pr-2"
              >
                <ChevronDown className="size-3.5" />
              </button>
            ) : null}
          </div>
        );
      })}
      {dialog ? (
        <TabDialog
          name={wb.tab.name}
          index={wb.tabIndex}
          count={wb.book.tabs.length}
          onRename={(name) => wb.renameTab(wb.tab.id, name)}
          onMove={(position) => wb.moveTab(wb.tab.id, position)}
          onDelete={async () => {
            setDialog(false);
            const gone = wb.tab.id;
            await wb.deleteTab(gone);
            const next = wb.book.tabs.find((tab) => tab.id !== gone);
            if (next) onOpen(next.id);
          }}
          onClose={() => setDialog(false)}
        />
      ) : null}
    </div>
  );
}
