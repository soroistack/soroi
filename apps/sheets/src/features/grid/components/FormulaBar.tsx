import type { SheetCommands } from "~/features/grid/components/use-sheet-commands";
import { cellName } from "~/features/formulas/address";

// The active cell's address and what it holds. Typing here edits the cell.
export function FormulaBar({
  sheet,
}: {
  sheet: Pick<
    SheetCommands,
    | "active"
    | "activeCell"
    | "area"
    | "edit"
    | "onEditorKey"
    | "setEdit"
    | "startEdit"
  >;
}) {
  const { active, edit, area } = sheet;
  const many = area.top !== area.bottom || area.left !== area.right;
  const address = many
    ? `${cellName(area.top, area.left)}:${cellName(area.bottom, area.right)}`
    : cellName(active.row, active.col);
  return (
    <div className="border-line flex h-9 shrink-0 items-center border-b">
      <div className="border-line text-fg-muted flex h-full w-28 shrink-0 items-center border-r px-3 font-mono text-xs tabular-nums">
        {address}
      </div>
      <span
        className="text-fg-subtle px-2 font-mono text-xs select-none"
        aria-hidden
      >
        fx
      </span>
      <input
        value={edit ? edit.text : (sheet.activeCell?.input ?? "")}
        onFocus={() => {
          if (!edit) sheet.startEdit("edit", undefined, "bar");
          else if (edit.source !== "bar")
            sheet.setEdit({ ...edit, source: "bar" });
        }}
        onChange={(event) =>
          sheet.setEdit({
            mode: "edit",
            source: "bar",
            text: event.target.value,
          })
        }
        onKeyDown={sheet.onEditorKey}
        spellCheck={false}
        aria-label={`Contents of ${cellName(active.row, active.col)}`}
        className="h-full min-w-0 flex-1 bg-transparent pr-3 font-mono text-sm outline-none"
      />
    </div>
  );
}
