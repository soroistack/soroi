import { Button } from "@soroi/ui";
import { Copy } from "lucide-react";
import { toast } from "sonner";

export function CodeBlock({ code, label }: { code: string; label: string }) {
  return (
    <div className="rounded-control border-line bg-raised/50 flex items-start gap-2 border py-2 pr-2 pl-3">
      <pre className="text-caption text-fg-muted min-w-0 flex-1 overflow-x-auto py-1 font-mono whitespace-pre">
        {code}
      </pre>
      <Button
        size="icon"
        variant="ghost"
        aria-label={label}
        onClick={() =>
          void navigator.clipboard
            .writeText(code)
            .then(() => toast.success("Copied."))
        }
      >
        <Copy className="size-3.5" />
      </Button>
    </div>
  );
}
