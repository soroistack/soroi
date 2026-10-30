import { useEffect, useRef, useState } from "react";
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
  const shown = useRef(0);

  // effect: an interval turns the examples while `active`. Each turn tells the form, which
  // starts with the first example.
  useEffect(() => {
    if (!active || reduceMotion) return;
    const timer = window.setInterval(() => {
      shown.current = (shown.current + 1) % EXAMPLE_PROMPTS.length;
      setIndex(shown.current);
      onChange(EXAMPLE_PROMPTS[shown.current] ?? EXAMPLE_PROMPTS[0]);
    }, ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [active, reduceMotion, onChange]);

  const example = EXAMPLE_PROMPTS[index] ?? EXAMPLE_PROMPTS[0];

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
