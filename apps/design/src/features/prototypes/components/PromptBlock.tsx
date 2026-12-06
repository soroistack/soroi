import { ClipboardCopy } from "lucide-react";
import { copyText } from "~/features/sharing/clipboard";
import { Button } from "~/ui/Button";

// A ready prompt for the person's own agent, with a copy button. Design never runs it.
export function PromptBlock({
  prompt,
  label = "Copy prompt",
}: {
  prompt: string;
  label?: string;
}) {
  return (
    <div className="bg-raised rounded-control flex flex-col gap-3 p-3 sm:flex-row sm:items-start">
      <p className="text-fg-muted text-caption min-w-0 flex-1 font-mono whitespace-pre-wrap">
        {prompt}
      </p>
      <Button
        size="sm"
        variant="primary"
        onClick={() =>
          copyText(
            prompt,
            "Prompt copied. Paste it into Claude Code or your agent.",
          )
        }
      >
        <ClipboardCopy />
        {label}
      </Button>
    </div>
  );
}
