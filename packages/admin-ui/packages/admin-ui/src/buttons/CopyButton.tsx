import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "./Button";

interface CopyButtonProps {
  // The text, or a function that builds it when clicked.
  value: string | (() => string);
  label?: string;
  copiedLabel?: string;
  size?: "sm" | "md";
}

export function CopyButton({
  value,
  label = "Copy",
  copiedLabel = "Copied",
  size = "md",
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      size={size}
      icon={copied ? Check : Copy}
      onClick={async () => {
        await navigator.clipboard.writeText(typeof value === "function" ? value() : value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? copiedLabel : label}
    </Button>
  );
}
