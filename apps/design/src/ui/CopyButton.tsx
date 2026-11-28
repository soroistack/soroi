import { useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "~/ui/class-names";

export function CopyButton({
  value,
  label = "value",
  className,
}: {
  value: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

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
      aria-label={copied ? `Copied ${label}` : `Copy ${label}`}
      className={cn(
        "rounded-chip text-fg-subtle hover:bg-raised hover:text-fg inline-grid size-7 shrink-0 cursor-pointer place-items-center transition-colors",
        copied && "text-accent hover:text-accent",
        className,
      )}
    >
      <Icon className="size-3.5" />
    </button>
  );
}
