import type { SheetCommands } from "~/features/grid/components/use-sheet-commands";
import type { WorkbookState } from "~/features/grid/components/use-workbook";
import { useRef } from "react";
import {
  BetweenHorizontalStart,
  BetweenVerticalStart,
  Bold,
  Download,
  FileUp,
  Redo2,
  TableColumnsSplit,
  TableRowsSplit,
  Undo2,
} from "lucide-react";
import { readCsvFile } from "~/features/csv/csv-file";
import { ToolButton } from "~/features/grid/components/ToolButton";

export function Toolbar({
  wb,
  sheet,
  onExport,
  onImported,
}: {
  wb: WorkbookState;
  sheet: SheetCommands;
  onExport: () => void;
  onImported: (tabId: string) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const { area } = sheet;
  const rows = area.bottom - area.top + 1;
  const cols = area.right - area.left + 1;
  return (
    <div className="flex shrink-0 items-center gap-0.5 overflow-x-auto">
      <ToolButton label="Undo" keys="Ctrl+Z" onClick={() => wb.undo()}>
        <Undo2 />
      </ToolButton>
      <ToolButton label="Redo" keys="Ctrl+Y" onClick={() => wb.redo()}>
        <Redo2 />
      </ToolButton>
      <span className="bg-line mx-1.5 h-5 w-px shrink-0" />
      <ToolButton
        label="Bold"
        keys="Ctrl+B"
        active={Boolean(sheet.activeCell?.bold)}
        onClick={sheet.toggleBold}
      >
        <Bold />
      </ToolButton>
      <span className="bg-line mx-1.5 h-5 w-px shrink-0" />
      <ToolButton
        label={rows > 1 ? `Insert ${rows} rows above` : "Insert a row above"}
        onClick={() =>
          wb.editLines({
            axis: "row",
            at: area.top,
            count: Math.min(rows, 1000),
          })
        }
      >
        <BetweenHorizontalStart />
      </ToolButton>
      <ToolButton
        label={rows > 1 ? `Delete ${rows} rows` : "Delete the row"}
        onClick={() =>
          wb.editLines({
            axis: "row",
            at: area.top,
            count: -Math.min(rows, 1000),
          })
        }
      >
        <TableRowsSplit />
      </ToolButton>
      <ToolButton
        label={
          cols > 1 ? `Insert ${cols} columns left` : "Insert a column left"
        }
        onClick={() =>
          wb.editLines({
            axis: "col",
            at: area.left,
            count: Math.min(cols, 1000),
          })
        }
      >
        <BetweenVerticalStart />
      </ToolButton>
      <ToolButton
        label={cols > 1 ? `Delete ${cols} columns` : "Delete the column"}
        onClick={() =>
          wb.editLines({
            axis: "col",
            at: area.left,
            count: -Math.min(cols, 1000),
          })
        }
      >
        <TableColumnsSplit />
      </ToolButton>
      <span className="bg-line mx-1.5 h-5 w-px shrink-0" />
      <input
        ref={fileInput}
        type="file"
        accept=".csv,.tsv,.txt,text/csv"
        className="hidden"
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          const tab = await readCsvFile(file);
          onImported((await wb.addTab(tab)).id);
        }}
      />
      <ToolButton
        label="Open a CSV file as a new tab"
        onClick={() => fileInput.current?.click()}
      >
        <FileUp />
      </ToolButton>
      <ToolButton label="Download this tab as CSV" onClick={onExport}>
        <Download />
      </ToolButton>
    </div>
  );
}
