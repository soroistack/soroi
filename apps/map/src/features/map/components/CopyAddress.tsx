import { useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyAddress({ address }: { address: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const copy = async () => {
    await navigator.clipboard.writeText(address);
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1500);
  };

  const Icon = copied ? Check : Copy;
  return (
    <button
      type="button"
      title="Copy address"
      onClick={() => void copy()}
      className="bg-raised hover:bg-raised/70 flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors"
    >
      <span className="text-fg min-w-0 flex-1 text-sm">{address}</span>
      <span
        aria-live="polite"
        className="text-fg-muted flex shrink-0 items-center gap-1.5 text-xs"
      >
        <Icon className="size-4" />
        {copied ? "Copied" : "Copy"}
      </span>
    </button>
  );
}
