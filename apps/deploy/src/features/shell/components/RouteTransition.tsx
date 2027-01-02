import type { ReactNode } from "react";
import { useMatches } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { duration, ease } from "~/ui/motion-presets";

// Enter-only fade per pathname. No exit: the old Outlet would already show the new route.
// `initial={false}` keeps the server-rendered page visible without a flash.
export function RouteTransition({ children }: { children: ReactNode }) {
  const pathname = useMatches({
    select: (matches) => matches.at(-1)?.pathname,
  });

  return (
    <AnimatePresence initial={false}>
      <motion.div
        key={pathname}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: duration.slow, ease: ease.out }}
        className="flex min-w-0 flex-1 flex-col"
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
