import type { ReactNode } from "react";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "~/ui/class-names";

// One spec value. A click copies it, because devs paste these into code.
export function CopyValue({
  label,
  value,
  display,
  className,
}: {
  label: ReactNode;
  value: string;
  display?: ReactNode;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      title={`Copy ${value}`}
      className={cn(
        "group hover:bg-raised flex min-h-7 w-full cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-xs transition-colors",
        className,
      )}
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
      }}
    >
      <span className="text-fg-subtle w-20 shrink-0">{label}</span>
      <span className="text-fg min-w-0 flex-1 truncate font-mono">
        {display ?? value}
      </span>
      {copied ? (
        <Check className="text-add size-3.5 shrink-0" />
      ) : (
        <Copy className="text-fg-subtle size-3.5 shrink-0 opacity-0 group-hover:opacity-100" />
      )}
    </button>
  );
}
