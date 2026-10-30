import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { EXAMPLE_PROMPTS } from "~/features/landing/launch-prompt";
import { duration, ease } from "~/ui/motion-presets";

const ROTATE_MS = 5000;

// The example under an empty prompt. It changes every few seconds while `active`.
// `onChange` lets the form use the shown example when the person submits an empty box.
export function RotatingPlaceholder({
  active,
  onChange,
}: {
  active: boolean;
  onChange: (example: string) => void;
}) {
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!active || reduceMotion) return;
    const timer = window.setInterval(
      () => setIndex((current) => (current + 1) % EXAMPLE_PROMPTS.length),
      ROTATE_MS,
    );
    return () => window.clearInterval(timer);
  }, [active, reduceMotion]);

  const example = EXAMPLE_PROMPTS[index] ?? EXAMPLE_PROMPTS[0];
  useEffect(() => onChange(example), [example, onChange]);

  return (
    <span
      aria-hidden
      className="text-fg-subtle pointer-events-none absolute inset-0 overflow-hidden"
    >
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={example}
          initial={{ opacity: 0, y: 6 }}
          animate={{
            opacity: 1,
            y: 0,
            transition: { duration: duration.slow, ease: ease.out },
          }}
          exit={{
            opacity: 0,
            y: -6,
            transition: { duration: duration.base, ease: ease.in },
          }}
          className="block"
        >
          {example}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
