import type { MotionValue } from "motion/react";
import { motion, useTransform } from "motion/react";

interface DeckDotProps {
  position: MotionValue<number>;
  index: number;
}

export function DeckDot({ position, index }: DeckDotProps) {
  const opacity = useTransform(position, (p) =>
    Math.max(0.25, 1 - Math.abs(p - index)),
  );
  const scale = useTransform(
    position,
    (p) => 1 + Math.max(0, 0.6 - Math.abs(p - index)),
  );
  return (
    <motion.span
      style={{ opacity, scale }}
      className="bg-ion size-1.5 rounded-full shadow-[0_0_8px_var(--color-ion)]"
    />
  );
}
