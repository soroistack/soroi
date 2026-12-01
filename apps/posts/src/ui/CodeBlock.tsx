import { Button, cn } from "@soroi/ui";
import { Copy } from "lucide-react";
import { toast } from "sonner";

// `wrap` breaks long lines, for prompts. Commands keep one line and scroll.
export function CodeBlock({
  code,
  label,
  wrap = false,
}: {
  code: string;
  label: string;
  wrap?: boolean;
}) {
  return (
    <div className="rounded-control border-line bg-raised/50 flex items-start gap-2 border py-2 pr-2 pl-3">
      <pre
        className={cn(
          "text-caption text-fg-muted min-w-0 flex-1 overflow-x-auto py-1",
          wrap
            ? "font-sans break-words whitespace-pre-wrap"
            : "font-mono whitespace-pre",
        )}
      >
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
