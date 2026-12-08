import { Button } from "@soroi/ui";
import { Copy } from "lucide-react";
import { toast } from "sonner";

export function CopyButton({ text, label }: { text: string; label: string }) {
  return (
    <Button
      size="sm"
      variant="ghost"
      aria-label={label}
      title={label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          toast.success("Copied.");
        } catch {
          toast.error("Could not copy. Select the text and copy it by hand.");
        }
      }}
    >
      <Copy />
      Copy
    </Button>
  );
}
