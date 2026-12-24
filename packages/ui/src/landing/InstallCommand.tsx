import { useState } from "react";

export function InstallCommand({ system, command }: { system: string; command: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard.writeText(command);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }
  return (
    <div className="min-w-0">
      <div className="flex min-h-11 items-center justify-between gap-4">
        <h3 className="font-medium">{system}</h3>
        <button
          type="button"
          onClick={() => void copy()}
          aria-label={`Copy the command for ${system}`}
          className="text-fg-muted hover:text-fg min-h-11 cursor-pointer text-sm font-medium transition-colors duration-150"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="bg-raised rounded-control overflow-x-auto px-4 py-3 font-mono text-sm leading-6">{command}</pre>
    </div>
  );
}
