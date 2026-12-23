import type { FileFormat } from "~/features/files/spreadsheet-file";
import { useRef, useState } from "react";
import { Download } from "lucide-react";
import { FILE_FORMATS, FORMAT_LABELS } from "~/features/files/spreadsheet-file";
import { ToolButton } from "~/features/grid/components/ToolButton";

const ROW =
  "rounded-chip text-fg hover:bg-raised cursor-pointer px-2.5 py-1.5 text-left text-sm whitespace-nowrap";

export function ExportMenu({
  onExport,
  onCopyCsv,
}: {
  onExport: (format: FileFormat) => void;
  onCopyCsv: () => void;
}) {
  // The toolbar scrolls sideways and would clip the menu, so the menu sits fixed under the button.
  // It opens to the left, since the button sits near the right edge.
  const [at, setAt] = useState<{ right: number; top: number } | null>(null);
  const anchor = useRef<HTMLDivElement>(null);
  function toggle() {
    const box = anchor.current?.getBoundingClientRect();
    setAt(
      at || !box
        ? null
        : { right: window.innerWidth - box.right, top: box.bottom + 4 },
    );
  }
  function run(action: () => void) {
    setAt(null);
    action();
  }
  return (
    <div ref={anchor} className="shrink-0">
      <ToolButton
        label="Download or copy"
        active={at !== null}
        onClick={toggle}
      >
        <Download />
      </ToolButton>
      {at ? (
        <>
          <div
            className="fixed inset-0 z-40"
            onMouseDown={(event) => {
              event.preventDefault();
              setAt(null);
            }}
          />
          <div
            style={at}
            className="bg-surface shadow-menu rounded-control fixed z-50 flex flex-col p-1.5"
          >
            {FILE_FORMATS.map((format) => (
              <button
                key={format}
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => run(() => onExport(format))}
                className={ROW}
              >
                Download as {FORMAT_LABELS[format]}
              </button>
            ))}
            <span className="bg-line mx-1 my-1 h-px" />
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => run(onCopyCsv)}
              className={ROW}
            >
              Copy this tab as CSV
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}
