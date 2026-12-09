import { useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useT } from "~/features/i18n/use-t";
import { cn } from "~/ui/class-names";
import { duration } from "~/ui/motion-presets";

interface CopyButtonProps {
  value: string;
  // What is copied, for the accessible name, e.g. "IPv4 address".
  label?: string;
  className?: string;
}

export function CopyButton({
  value,
  label,
  className,
}: CopyButtonProps) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // The check mark shows for 1.5 s. Another click starts the time again.
  async function copy() {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1500);
  }

  const Icon = copied ? Check : Copy;

  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label={
        label
          ? copied
            ? t("ui.copyButton.copiedLabel", { label })
            : t("ui.copyButton.copyLabel", { label })
          : copied
            ? t("ui.copyButton.copied")
            : t("ui.copyButton.copy")
      }
      className={cn(
        "rounded-chip text-fg-subtle hover:bg-raised hover:text-fg inline-grid size-7 shrink-0 cursor-pointer place-items-center transition-colors",
        copied && "text-ion hover:text-ion",
        className,
      )}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={copied ? "check" : "copy"}
          initial={{ opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.5 }}
          transition={{ duration: duration.fast }}
          className="grid place-items-center"
        >
          <Icon className="size-3.5" />
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
