import { useEffect } from "react";
import {
  motion,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";
import { cn } from "~/ui/class-names";

const defaultFormat = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

interface NumberTickerProps {
  value: number;
  // Start value on first render. Defaults to `value`, so SSR shows the real number.
  from?: number;
  format?: (value: number) => string;
  className?: string;
}

export function NumberTicker({
  value,
  from,
  format = (n) => defaultFormat.format(n),
  className,
}: NumberTickerProps) {
  const reduceMotion = useReducedMotion();
  const spring = useSpring(from ?? value, {
    stiffness: 140,
    damping: 24,
    restDelta: 0.001,
  });
  const display = useTransform(spring, (current) => format(current));

  // effect: the spring is a motion value outside React. It follows each new value.
  useEffect(() => {
    if (reduceMotion === true) spring.jump(value);
    else spring.set(value);
  }, [spring, value, reduceMotion]);

  return (
    <motion.span className={cn("font-mono tabular-nums", className)}>
      {display}
    </motion.span>
  );
}
