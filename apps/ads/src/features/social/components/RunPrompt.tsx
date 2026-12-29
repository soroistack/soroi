import { Button } from "@soroi/ui";
import { Copy } from "lucide-react";
import { toast } from "sonner";

const PROMPT =
  "Do a social run in Soroi Ads: call ads_get_social and follow its steps.";

export function RunPrompt() {
  return (
    <div className="flex items-center gap-3">
      <p className="text-fg-muted flex-1 text-sm">{PROMPT}</p>
      <Button
        size="sm"
        onClick={() => {
          void navigator.clipboard.writeText(PROMPT);
          toast.success("Copied. Paste it into your agent.");
        }}
      >
        <Copy />
        Copy the prompt
      </Button>
    </div>
  );
}
