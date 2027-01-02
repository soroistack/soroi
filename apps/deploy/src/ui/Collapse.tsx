import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "~/ui/class-names";
import { duration } from "~/ui/motion-presets";

interface CollapseProps {
  as?: "div" | "li";
  id?: string;
  enter?: boolean;
  className?: string;
  children: ReactNode;
}

const closed = { height: 0, opacity: 0 };
const open = { height: "auto", opacity: 1 };

export function Collapse({
  as = "div",
  id,
  enter = true,
  className,
  children,
}: CollapseProps) {
  const reducedMotion = useReducedMotion();
  const Element = as === "li" ? motion.li : motion.div;

  return (
    <Element
      id={id}
      initial={enter ? closed : false}
      animate={open}
      exit={closed}
      transition={{
        duration: reducedMotion ? 0 : duration.slow,
        ease: "easeInOut",
      }}
      className={cn("overflow-hidden", className)}
    >
      {children}
    </Element>
  );
}
