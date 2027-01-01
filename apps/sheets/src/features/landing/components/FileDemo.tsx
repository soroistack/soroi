import type { DemoBook } from "~/features/landing/demo-trip";
import { useRef, useState } from "react";
import { cn } from "@soroi/ui";
import { FileSpreadsheet, FileUp } from "lucide-react";
import {
  OPEN_ACCEPT,
  readSpreadsheet,
} from "~/features/files/spreadsheet-file";
import { DemoSheet } from "~/features/landing/components/DemoSheet";
import { DemoWorkbook } from "~/features/landing/components/DemoWorkbook";
import {
  demoBook,
  RASMUS_FILE,
  rasmusBook,
} from "~/features/landing/demo-trip";
import { formatOf } from "~/features/workbooks/format";

const button =
  "rounded-control inline-flex h-11 cursor-pointer items-center gap-2.5 px-4 text-sm font-semibold transition-colors duration-150";

// Starts with the file of the other family. Opens an Excel, OpenDocument or CSV file of the visitor
// with the app's own reader. Nothing leaves the browser.
export function FileDemo() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [opened, setOpened] = useState({
    count: 0,
    name: RASMUS_FILE,
    book: rasmusBook,
  });
  const [tabId, setTabId] = useState("0");
  const [error, setError] = useState<string | null>(null);

  function show(name: string, book: DemoBook) {
    setError(null);
    setTabId("0");
    setOpened((old) => ({ count: old.count + 1, name, book }));
  }

  async function open(name: string, bytes: Uint8Array) {
    try {
      const { tabs } = await readSpreadsheet(name, bytes);
      show(
        name,
        demoBook(
          tabs.map((tab) => ({
            name: tab.name,
            cells: tab.cells.map((cell) => ({ ...cell, ...formatOf(cell) })),
          })),
        ),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          className={cn(button, "bg-surface hover:bg-accent/20")}
        >
          <FileUp className="text-accent size-4" />
          Open a file of yours
        </button>
        {opened.name === RASMUS_FILE ? null : (
          <button
            type="button"
            onClick={() => show(RASMUS_FILE, rasmusBook)}
            className={cn(
              button,
              "text-fg-muted hover:text-fg hover:bg-surface",
            )}
          >
            Back to {RASMUS_FILE}
          </button>
        )}
        <input
          ref={fileInput}
          type="file"
          accept={OPEN_ACCEPT}
          aria-label="Open a file of yours"
          className="hidden"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file)
              await open(file.name, new Uint8Array(await file.arrayBuffer()));
          }}
        />
      </div>
      {error ? (
        <p role="alert" className="text-danger text-sm">
          {error}
        </p>
      ) : null}
      <p className="flex min-w-0 items-center gap-2.5 text-sm font-semibold">
        <FileSpreadsheet className="text-accent size-4 shrink-0" />
        <span className="truncate">{opened.name}</span>
      </p>
      <DemoWorkbook key={opened.count} book={opened.book}>
        <div className="sheets-frame">
          <DemoSheet key={tabId} tabId={tabId} />
          <div className="bg-cell-head flex h-11 items-stretch overflow-x-auto">
            {opened.book.tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={tab.id === tabId}
                onClick={() => setTabId(tab.id)}
                className={cn(
                  "shrink-0 cursor-pointer px-4 text-sm transition-colors duration-150",
                  tab.id === tabId
                    ? "bg-surface font-medium"
                    : "text-fg-muted hover:text-fg",
                )}
              >
                {tab.name}
              </button>
            ))}
          </div>
        </div>
      </DemoWorkbook>
    </div>
  );
}
