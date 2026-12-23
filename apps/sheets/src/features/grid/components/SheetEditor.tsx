import type { FileFormat } from "~/features/files/spreadsheet-file";
import { useRef, useState } from "react";
import { focusFindField, useFindShortcut } from "@soroi/ui";
import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { downloadBytes, exportBytes } from "~/features/files/spreadsheet-file";
import { FindBar } from "~/features/grid/components/FindBar";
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
  const sheet = useSheetCommands(
    wb,
    () => scrollRef.current?.focus({ preventScroll: true }),
    () => void wb.addTab({}).then((made) => openTab(made.id)),
  );

  const [finding, setFinding] = useState(false);
  const findInput = useRef<HTMLInputElement>(null);
  useFindShortcut(() => {
    if (!focusFindField(findInput.current)) setFinding(true);
  });

  function openTab(id: string) {
    sheet.setEdit(null);
    sheet.select({ row: 0, col: 0 });
    void navigate({
      to: "/s/$workbookId",
      params: { workbookId },
      search: { tab: id },
    });
  }

  // .xlsx and .ods hold every tab. CSV and TSV hold the shown values of the open tab.
  async function exportFile(format: FileFormat) {
    const oneTab =
      (format === "csv" || format === "tsv") && wb.book.tabs.length > 1;
    const name = oneTab ? `${wb.book.title} - ${wb.tab.name}` : wb.book.title;
    const bytes = await exportBytes(wb.book.tabs, wb.tabIndex, format);
    downloadBytes(`${name.replace(/[/\\]/g, "-")}.${format}`, bytes, format);
  }

  async function copyCsv() {
    const bytes = await exportBytes(wb.book.tabs, wb.tabIndex, "csv");
    try {
      await navigator.clipboard.writeText(new TextDecoder().decode(bytes));
      toast.success("Tab copied as CSV");
    } catch {
      toast.error("The browser did not allow copying.");
    }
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
          onExport={(format) => void exportFile(format)}
          onCopyCsv={() => void copyCsv()}
          onImported={openTab}
        />
        <div className="ml-auto">
          <ShareButton workbookId={workbookId} shareId={wb.book.shareId} />
        </div>
      </div>
      <FormulaBar sheet={sheet} />
      <div className="relative flex min-h-0 flex-1 flex-col">
        {finding ? (
          <FindBar
            wb={wb}
            sheet={sheet}
            inputRef={findInput}
            onClose={() => {
              setFinding(false);
              scrollRef.current?.focus({ preventScroll: true });
            }}
          />
        ) : null}
        <Grid wb={wb} sheet={sheet} scrollRef={scrollRef} />
      </div>
      <TabBar wb={wb} onOpen={openTab} />
    </div>
  );
}
