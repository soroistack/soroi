import { Button } from "@soroi/ui";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";

// Support has no AI of its own. The person copies this into their own agent, which answers over MCP.
export function AgentPromptButton({ number }: { number: number }) {
  const prompt = `Read Soroi Support conversation #${number} and draft an answer to the customer. Show me the draft before you send it.`;
  return (
    <Button
      size="sm"
      variant="ghost"
      title={prompt}
      onClick={async () => {
        await navigator.clipboard.writeText(prompt);
        toast.success("Prompt copied. Paste it into your agent.");
      }}
    >
      <Sparkles />
      <span className="hidden lg:inline">Copy prompt for your agent</span>
    </Button>
  );
}
