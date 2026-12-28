import { useRef } from "react";
import { FormulaBar } from "~/features/grid/components/FormulaBar";
import { Grid } from "~/features/grid/components/Grid";
import { useSheetCommands } from "~/features/grid/components/use-sheet-commands";
import { useWorkbook } from "~/features/grid/components/use-workbook";

const nothing = () => undefined;

// The formula bar and the grid of the app, inside a DemoWorkbook.
export function DemoSheet({ tabId }: { tabId: string }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const wb = useWorkbook("demo", tabId);
  const sheet = useSheetCommands(
    wb,
    () => scrollRef.current?.focus({ preventScroll: true }),
    nothing,
  );
  return (
    <div
      // In the app Tab walks through the cells. Here it must also lead out of the grid.
      onKeyDownCapture={(event) => {
        if (event.key === "Tab" && !sheet.edit) event.stopPropagation();
      }}
      className="sheets-try flex flex-col"
    >
      <FormulaBar sheet={sheet} />
      <Grid wb={wb} sheet={sheet} scrollRef={scrollRef} />
    </div>
  );
}
