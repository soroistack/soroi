import { useEffect, useRef, useState } from "react";
import { copyText } from "~/lib/clipboard";

type Props = {
  text: string | (() => string);
  label: string;
  copiedLabel?: string;
  className?: string;
  disabled?: boolean;
};

export function CopyButton({ text, label, copiedLabel = "Copied", className, disabled }: Props) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    await copyText(typeof text === "function" ? text() : text);
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button type="button" onClick={copy} className={className} disabled={disabled}>
      <span aria-live="polite">{copied ? copiedLabel : label}</span>
    </button>
  );
}
