import type { MotionValue } from "motion/react";
import { DeckDot } from "~/features/vulnerabilities/components/DeckDot";

interface DeckProgressProps {
  position: MotionValue<number>;
  total: number;
}

// One dot per card under the deck. The front card's dot is lit.
export function DeckProgress({ position, total }: DeckProgressProps) {
  if (total < 2) return null;
  return (
    <div
      aria-hidden
      className="absolute bottom-4 flex items-center gap-2 sm:bottom-6"
    >
      {Array.from({ length: total }, (_, index) => (
        <DeckDot key={index} position={position} index={index} />
      ))}
    </div>
  );
}
