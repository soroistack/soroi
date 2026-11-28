import { useState } from "react";
import { cn } from "~/ui/class-names";

// A small code chip that copies itself on click.
export function CopyChip({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      title={`Copy ${value}`}
      className={cn(
        "hover:border-accent/50 border-line bg-raised/60 text-2xs h-6 cursor-pointer rounded-md border px-1.5 font-mono transition-colors",
        copied ? "text-add" : "text-fg",
        className,
      )}
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1000);
      }}
    >
      {copied ? "Copied" : value}
    </button>
  );
}
