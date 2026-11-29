import { useState } from "react";
import { Icon } from "~/ui/Icon";

export function CopyButton({
  text,
  label = "Copy",
}: {
  text: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={copied ? "Copied" : label}
      title={copied ? "Copied" : label}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
      }}
      className={`rounded-chip hover:bg-raised inline-grid size-8 shrink-0 cursor-pointer place-items-center transition-colors ${copied ? "text-tone-leaf" : "text-fg-subtle hover:text-fg"}`}
    >
      <Icon name={copied ? "check" : "copy"} className="size-4" />
    </button>
  );
}
