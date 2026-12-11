import { useState } from "react";
import { cn } from "@soroi/ui";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";

// One tap copies the value. The row shows `display` when the copied text differs from what reads well.
export function CopyRow({
  label,
  value,
  display,
  mono = false,
}: {
  label: string;
  value: string;
  display?: string;
  mono?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error(
        "The browser did not let Split copy. Select the text instead.",
      );
    }
  }

  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label={`Copy ${label.toLowerCase()}`}
      className="bg-raised/60 hover:bg-raised rounded-control group flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left transition-colors active:scale-99"
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-fg-subtle text-caption">{label}</span>
        <span
          className={cn(
            "text-fg break-all select-text",
            mono ? "font-mono text-sm" : "text-sm",
          )}
        >
          {display ?? value}
        </span>
      </span>
      <span
        className={cn(
          "text-caption flex shrink-0 items-center gap-1",
          copied ? "text-add" : "text-fg-subtle group-hover:text-fg",
        )}
      >
        {copied ? (
          <Check className="size-3.5" />
        ) : (
          <Copy className="size-3.5" />
        )}
        {copied ? "Copied" : "Copy"}
      </span>
    </button>
  );
}
