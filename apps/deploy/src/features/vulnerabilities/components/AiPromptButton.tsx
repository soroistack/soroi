import { useRef, useState } from "react";
import { Check, Sparkles } from "lucide-react";
import { Button } from "~/ui/Button";

// The one primary action in the panel: a prompt for an AI agent connected to Dokkr's MCP server.
export function AiPromptButton({ prompt }: { prompt: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  async function copy() {
    await navigator.clipboard.writeText(prompt);
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="primary"
        size="lg"
        onClick={() => void copy()}
        className="w-full"
      >
        {copied ? (
          <Check className="size-4" />
        ) : (
          <Sparkles className="size-4" />
        )}
        {copied ? "Copied" : "Copy prompt for AI"}
      </Button>
      <p className="text-fg-subtle text-xs leading-relaxed">
        Paste it into Claude Code or another agent connected to Soroi Deploy's
        MCP server. It finds the affected servers and apps through Soroi Deploy,
        patches the app code, and gives you the server commands.
      </p>
    </div>
  );
}
