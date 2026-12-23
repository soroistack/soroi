import type { RefObject } from "react";
import { useEffect, useState } from "react";

export interface BillThread {
  personId: string;
  d: string;
  end: [number, number];
}

// The way from each share on the bill (the rows in data-shares) to the person who gets it
// (data-person). Side by side it is a curve, one above the other it is a branch from the bill.
export function useBillThreads(stage: RefObject<HTMLElement | null>) {
  const [threads, setThreads] = useState<BillThread[]>([]);

  useEffect(() => {
    const root = stage.current;
    const bill = root?.querySelector<HTMLElement>("[data-sheet='hub']");
    if (!root || !bill) return;
    const measure = () => {
      const origin = root.getBoundingClientRect();
      const billBottom = bill.getBoundingClientRect().bottom - origin.top;
      const shares = [...root.querySelectorAll("[data-shares] li")];
      const rows = [...root.querySelectorAll<HTMLElement>("[data-person]")];
      setThreads(
        rows.map((row, i) => {
          const to = row.getBoundingClientRect();
          const from = shares[i]!.getBoundingClientRect();
          const x2 = to.left - origin.left;
          const y2 = to.top + to.height / 2 - origin.top;
          const x1 = from.right - origin.left + 8;
          const y1 = from.top + from.height / 2 - origin.top;
          const half = (x1 + x2) / 2;
          const trunk = x2 - 18;
          return {
            personId: row.dataset.person!,
            d:
              x2 > x1
                ? `M${x1} ${y1}C${half} ${y1} ${half} ${y2} ${x2} ${y2}`
                : `M${trunk} ${billBottom - 10}V${y2 - 10}Q${trunk} ${y2} ${trunk + 10} ${y2}H${x2}`,
            end: [x2, y2],
          };
        }),
      );
    };
    const resize = new ResizeObserver(measure);
    resize.observe(root);
    resize.observe(bill);
    return () => resize.disconnect();
  }, [stage]);

  return threads;
}
