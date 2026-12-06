import { useRef } from "react";
import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { downloadText } from "~/features/csv/csv-file";
import { writeDelimited } from "~/features/csv/delimited";
import { cellKey, keyCol, keyRow } from "~/features/formulas/address";
import { displayValue } from "~/features/formulas/values";
import { FormulaBar } from "~/features/grid/components/FormulaBar";
import { Grid } from "~/features/grid/components/Grid";
import { TabBar } from "~/features/grid/components/TabBar";
import { TitleInput } from "~/features/grid/components/TitleInput";
import { Toolbar } from "~/features/grid/components/Toolbar";
import { useSheetCommands } from "~/features/grid/components/use-sheet-commands";
import { useWorkbook } from "~/features/grid/components/use-workbook";
import { ShareButton } from "~/features/shares/components/ShareButton";

const route = getRouteApi("/_app/s/$workbookId");

export function SheetEditor() {
  const { workbookId } = route.useParams();
  const { tab: tabId } = route.useSearch();
  const navigate = useNavigate();
  const scrollRef = useRef<HTMLDivElement>(null);
  const wb = useWorkbook(workbookId, tabId);
  const sheet = useSheetCommands(wb, () =>
    scrollRef.current?.focus({ preventScroll: true }),
  );

  function openTab(id: string) {
    sheet.setEdit(null);
    sheet.select({ row: 0, col: 0 });
    void navigate({
      to: "/s/$workbookId",
      params: { workbookId },
      search: { tab: id },
    });
  }

  // The shown values, so the file opens the same in any other spreadsheet.
  function exportCsv() {
    const keys = [...wb.cells.keys()];
    const bottom = Math.max(-1, ...keys.map(keyRow));
    const right = Math.max(-1, ...keys.map(keyCol));
    const rows: string[][] = [];
    for (let row = 0; row <= bottom; row++) {
      const line: string[] = [];
      for (let col = 0; col <= right; col++)
        line.push(displayValue(wb.values.get(cellKey(row, col)) ?? null));
      rows.push(line);
    }
    const name =
      wb.book.tabs.length > 1
        ? `${wb.book.title} - ${wb.tab.name}`
        : wb.book.title;
    downloadText(
      `${name}.csv`,
      `${writeDelimited(rows, ",")}\n`,
      "text/csv;charset=utf-8",
    );
  }

  return (
    <div className="bg-surface flex min-h-0 flex-1 flex-col">
      <div className="border-line flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b px-3 py-1.5">
        <TitleInput
          key={workbookId}
          title={wb.book.title}
          onSave={wb.renameBook}
        />
        <Toolbar
          wb={wb}
          sheet={sheet}
          onExport={exportCsv}
          onImported={openTab}
        />
        <div className="ml-auto">
          <ShareButton workbookId={workbookId} shareId={wb.book.shareId} />
        </div>
      </div>
      <FormulaBar sheet={sheet} />
      <Grid wb={wb} sheet={sheet} scrollRef={scrollRef} />
      <TabBar wb={wb} onOpen={openTab} />
    </div>
  );
}
