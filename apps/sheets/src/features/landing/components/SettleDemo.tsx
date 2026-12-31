import { DemoSheet } from "~/features/landing/components/DemoSheet";
import { DemoWorkbook } from "~/features/landing/components/DemoWorkbook";
import { settleBook } from "~/features/landing/demo-trip";

export function SettleDemo() {
  return (
    <DemoWorkbook book={settleBook}>
      <p className="text-fg-muted pb-4 text-sm pointer-fine:hidden">
        Tap a cell, then type in the bar above the grid.
      </p>
      <div className="sheets-frame">
        <DemoSheet tabId="0" />
      </div>
    </DemoWorkbook>
  );
}
