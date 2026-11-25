import type { ReactNode } from "react";
import { motion } from "motion/react";

// Moves a live chart's content one step left per new point. The plot and the marker lane
// use the same slide, so a label stays above its line.
export function ChartSlide({
  stamp,
  span,
  window,
  intervalMs,
  children,
}: {
  stamp: number | undefined;
  span: number;
  window: number;
  intervalMs: number;
  children: ReactNode;
}) {
  return (
    <motion.div
      key={stamp}
      className="absolute inset-y-0 left-0"
      style={{ width: `${(span / window) * 100}%` }}
      initial={{ x: "0%" }}
      animate={{ x: `-${100 / span}%` }}
      transition={{ duration: intervalMs / 1000, ease: "linear" }}
    >
      {children}
    </motion.div>
  );
}
