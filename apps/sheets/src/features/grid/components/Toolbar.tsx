import type { FileFormat } from "~/features/files/spreadsheet-file";
import type { SheetCommands } from "~/features/grid/components/use-sheet-commands";
import type { WorkbookState } from "~/features/grid/components/use-workbook";
import type { NumberFormat } from "~/features/workbooks/format";
import { useRef } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  BetweenHorizontalStart,
  BetweenVerticalStart,
  Bold,
  FileUp,
  Italic,
  Redo2,
  RemoveFormatting,
  TableColumnsSplit,
  TableRowsSplit,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";
import {
  OPEN_ACCEPT,
  readSpreadsheet,
} from "~/features/files/spreadsheet-file";
import { ExportMenu } from "~/features/grid/components/ExportMenu";
import { FillPicker } from "~/features/grid/components/FillPicker";
import { ToolbarSelect } from "~/features/grid/components/ToolbarSelect";
import { ToolButton } from "~/features/grid/components/ToolButton";
import { formatOf } from "~/features/workbooks/format";

const ALIGN_BUTTONS = [
  { align: "left", label: "Align left", Icon: AlignLeft },
  { align: "center", label: "Align center", Icon: AlignCenter },
  { align: "right", label: "Align right", Icon: AlignRight },
] as const;

const FORMAT_OPTIONS = [
  { value: "", label: "Automatic" },
  { value: "number", label: "Number 1 234.50" },
  { value: "percent", label: "Percent 12.50%" },
  { value: "euro", label: "Euro 1 234.50 €" },
];

export function Toolbar({
  wb,
  sheet,
  onExport,
  onCopyCsv,
  onImported,
}: {
  wb: WorkbookState;
  sheet: SheetCommands;
  onExport: (format: FileFormat) => void;
  onCopyCsv: () => void;
  onImported: (tabId: string) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const { area } = sheet;
  const rows = area.bottom - area.top + 1;
  const cols = area.right - area.left + 1;
  const format = formatOf(sheet.activeCell);
  return (
    <div className="flex max-w-full shrink-0 items-center gap-0.5 overflow-x-auto">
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
        active={format.bold}
        onClick={() => sheet.toggle("bold")}
      >
        <Bold />
      </ToolButton>
      <ToolButton
        label="Italic"
        keys="Ctrl+I"
        active={format.italic}
        onClick={() => sheet.toggle("italic")}
      >
        <Italic />
      </ToolButton>
      {ALIGN_BUTTONS.map(({ align, label, Icon }) => (
        <ToolButton
          key={align}
          label={label}
          active={format.align === align}
          onClick={() =>
            sheet.setFormat({ align: format.align === align ? null : align })
          }
        >
          <Icon />
        </ToolButton>
      ))}
      <ToolbarSelect
        label="Number format"
        value={format.numberFormat ?? ""}
        options={FORMAT_OPTIONS}
        onChange={(value) =>
          sheet.setFormat({
            numberFormat: (value || null) as NumberFormat | null,
          })
        }
        className="w-28"
      />
      <FillPicker
        value={format.fill}
        onPick={(fill) => sheet.setFormat({ fill })}
      />
      <ToolButton label="Clear formatting" onClick={sheet.clearFormat}>
        <RemoveFormatting />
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
        accept={OPEN_ACCEPT}
        className="hidden"
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          try {
            const { tabs } = await readSpreadsheet(
              file.name,
              new Uint8Array(await file.arrayBuffer()),
            );
            const ids: string[] = [];
            for (const tab of tabs) ids.push((await wb.addTab(tab)).id);
            if (ids[0]) onImported(ids[0]);
          } catch (error) {
            toast.error(error instanceof Error ? error.message : String(error));
          }
        }}
      />
      <ToolButton
        label="Open an .xlsx, .ods or .csv file as new tabs"
        onClick={() => fileInput.current?.click()}
      >
        <FileUp />
      </ToolButton>
      <ExportMenu onExport={onExport} onCopyCsv={onCopyCsv} />
    </div>
  );
}
