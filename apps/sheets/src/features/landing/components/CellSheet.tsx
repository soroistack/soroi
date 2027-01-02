import type { ReactNode } from "react";

const COLS = Array.from({ length: 14 }, (_, i) => i);
const ROWS = Array.from({ length: 90 }, (_, i) => i);

// A piece of one big sheet with its column letters and row numbers. The numbers are CSS counters,
// and landing.css says at which cell each section starts.
export function CellSheet({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className="sheets-paper shadow-menu rounded-panel">
      <div aria-hidden className="sheets-cols">
        {COLS.map((col) => (
          <span key={col} />
        ))}
      </div>
      <div aria-hidden className="sheets-rows">
        {ROWS.map((row) => (
          <span key={row} />
        ))}
      </div>
      <div className={className}>{children}</div>
    </div>
  );
}
