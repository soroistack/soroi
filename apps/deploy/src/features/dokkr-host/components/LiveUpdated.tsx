import { motion } from "motion/react";
import { useSecondsSince } from "~/features/dokkr-host/use-seconds-since";

export function LiveUpdated({ updatedAt }: { updatedAt: number }) {
  const seconds = useSecondsSince(updatedAt);
  return (
    <span className="text-fg-subtle inline-flex items-center gap-2 font-mono text-xs">
      <span className="relative grid size-2 place-items-center">
        <motion.span
          key={updatedAt}
          aria-hidden
          className="bg-ion absolute inset-0 rounded-full"
          initial={{ scale: 2.6, opacity: 0.6 }}
          animate={{ scale: 1, opacity: 0 }}
          transition={{ duration: 0.9, ease: "easeOut" }}
        />
        <span className="bg-ion size-2 rounded-full" />
      </span>
      <span aria-live="off">
        Live{seconds === null ? "" : ` · updated ${seconds} s ago`}
      </span>
    </span>
  );
}
