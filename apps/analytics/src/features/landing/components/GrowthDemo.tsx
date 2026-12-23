import type { MouseEvent } from "react";
import type { ChartMode } from "~/features/stats/stats";
import { useState } from "react";
import {
  autumnDays,
  autumnSites,
  demoColor,
} from "~/features/landing/demo-sites";
import { CompareChart } from "~/features/stats/components/CompareChart";

// The comparison chart of the overview. Its links change this demo and not the address.
export function GrowthDemo() {
  const [mode, setMode] = useState<ChartMode>("visitors");

  function pick(e: MouseEvent) {
    const link = (e.target as Element).closest("a");
    if (!link) return;
    e.preventDefault();
    setMode(link.hash === "#growth" ? "growth" : "visitors");
  }

  return (
    <div onClickCapture={pick} className="analytics-compare">
      <CompareChart
        rows={autumnSites}
        days={autumnDays}
        mode={mode}
        colorOf={demoColor}
        modeHref={(next) => `#${next}`}
      />
    </div>
  );
}
