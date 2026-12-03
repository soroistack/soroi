import { useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyCommand({ command }: { command: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(command);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className="rounded-control border-line bg-surface flex min-w-0 items-center gap-2 border py-1.5 pr-1.5 pl-3">
      <code className="text-fg-muted min-w-0 flex-1 truncate font-mono text-xs">
        <span className="text-fg-subtle select-none">$ </span>
        {command}
      </code>
      <button
        type="button"
        onClick={copy}
        aria-label="Copy the command"
        className="rounded-chip text-fg-muted hover:bg-raised hover:text-fg grid size-7 shrink-0 place-items-center transition-colors"
      >
        {copied ? (
          <Check className="size-3.5" />
        ) : (
          <Copy className="size-3.5" />
        )}
      </button>
    </div>
  );
}
