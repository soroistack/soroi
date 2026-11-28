import { useState } from "react";
import { Check, Copy } from "lucide-react";

// The layer's className split into chips; one button copies the whole string.
export function ClassChips({ classes }: { classes: string[] }) {
  const [copied, setCopied] = useState(false);
  if (classes.length === 0)
    return <p className="text-fg-subtle px-2 text-xs">No classes.</p>;
  const text = classes.join(" ");
  return (
    <div className="flex flex-col gap-2 px-2">
      <div className="flex flex-wrap gap-1">
        {classes.map((name, position) => (
          <code
            key={`${name}-${position}`}
            className={
              name.includes("[")
                ? "bg-warn/15 text-warn text-2xs rounded-md px-1.5 py-0.5 font-mono"
                : "bg-raised text-fg text-2xs rounded-md px-1.5 py-0.5 font-mono"
            }
          >
            {name}
          </code>
        ))}
      </div>
      <button
        type="button"
        className="border-line-strong hover:border-accent/50 text-fg flex h-8 cursor-pointer items-center justify-center gap-2 rounded-lg border text-xs font-medium transition-colors"
        onClick={async () => {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        }}
      >
        {copied ? (
          <Check className="text-add size-3.5" />
        ) : (
          <Copy className="size-3.5" />
        )}
        {copied ? "Copied" : "Copy className"}
      </button>
    </div>
  );
}
