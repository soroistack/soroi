import { useState } from "react";
import { Button } from "@soroi/ui";
import { Check, Copy } from "lucide-react";

export function CopyText({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="bg-canvas rounded-control flex flex-col gap-2 p-3">
      <p className="text-caption max-h-32 overflow-y-auto font-mono wrap-anywhere whitespace-pre-wrap">
        {text}
      </p>
      <Button
        size="sm"
        className="self-start"
        onClick={() => {
          void navigator.clipboard.writeText(text).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          });
        }}
      >
        {copied ? <Check /> : <Copy />}
        {copied ? "Copied" : label}
      </Button>
    </div>
  );
}
