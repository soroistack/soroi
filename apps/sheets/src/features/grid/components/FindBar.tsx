import type { RefObject } from "react";
import type { SheetCommands } from "~/features/grid/components/use-sheet-commands";
import type { WorkbookState } from "~/features/grid/components/use-workbook";
import { useMemo, useState } from "react";
import { isFindShortcut } from "@soroi/ui";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { ToolButton } from "~/features/grid/components/ToolButton";
import { findCells, stepMatch } from "~/features/grid/find-cells";

// Find in the open tab. The grid draws only the rows in view, so the browser find bar misses
// the rest. Enter goes to the next match, Shift+Enter to the one before.
export function FindBar({
  wb,
  sheet,
  inputRef,
  onClose,
}: {
  wb: WorkbookState;
  sheet: SheetCommands;
  inputRef: RefObject<HTMLInputElement | null>;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const matches = useMemo(
    () => findCells(wb.cells, wb.values, query),
    [wb.cells, wb.values, query],
  );
  const at = matches.findIndex(
    (m) => m.row === sheet.active.row && m.col === sheet.active.col,
  );

  function go(step: 1 | -1) {
    const next = stepMatch(matches, sheet.active, step);
    if (next) sheet.select(next);
  }

  return (
    <div className="bg-raised rounded-control absolute top-9 right-4 z-50 flex items-center gap-1 p-1 shadow-lg">
      <input
        ref={inputRef}
        autoFocus
        value={query}
        onChange={(event) => {
          const text = event.target.value;
          setQuery(text);
          const first = findCells(wb.cells, wb.values, text)[0];
          if (first) sheet.select(first);
        }}
        onKeyDown={(event) => {
          if (isFindShortcut(event)) {
            event.preventDefault();
            event.currentTarget.select();
          }
          if (event.key === "Enter") {
            event.preventDefault();
            go(event.shiftKey ? -1 : 1);
          }
          if (event.key === "Escape") {
            event.preventDefault();
            onClose();
          }
        }}
        placeholder="Find in tab"
        aria-label="Find in tab"
        spellCheck={false}
        className="bg-surface rounded-chip h-8 w-48 px-2.5 text-sm outline-none"
      />
      <span className="text-fg-subtle w-16 text-center font-mono text-xs tabular-nums">
        {query.trim()
          ? matches.length
            ? `${at === -1 ? "-" : at + 1} of ${matches.length}`
            : "None"
          : ""}
      </span>
      <ToolButton
        label="Previous match"
        keys="Shift+Enter"
        onClick={() => go(-1)}
      >
        <ChevronUp />
      </ToolButton>
      <ToolButton label="Next match" keys="Enter" onClick={() => go(1)}>
        <ChevronDown />
      </ToolButton>
      <ToolButton label="Close" keys="Esc" onClick={onClose}>
        <X />
      </ToolButton>
    </div>
  );
}
