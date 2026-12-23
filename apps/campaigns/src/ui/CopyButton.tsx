import { Button } from "@soroi/ui";
import { Copy } from "lucide-react";
import { toast } from "sonner";

export function CopyButton({ value, label }: { value: string; label: string }) {
  return (
    <Button
      size="icon"
      variant="ghost"
      aria-label={`Copy ${label}`}
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        toast.success("Copied.");
      }}
    >
      <Copy />
    </Button>
  );
}
