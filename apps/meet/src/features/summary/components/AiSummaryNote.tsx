import type { AiSummary } from "~/features/summary/components/use-ai-summary";
import { NotebookPen } from "lucide-react";

// Everyone in the call sees this while the AI summary is on.
export function AiSummaryNote({ ai }: { ai: AiSummary }) {
  if (!ai.on) return null;
  return (
    <span
      role="status"
      className="text-caption flex min-w-0 items-center gap-1.5"
      title="Each person's browser turns what they say into text for the AI. Most browsers use their maker's speech service for this."
    >
      <NotebookPen className="text-accent size-4 shrink-0" />
      <span>
        AI summary is on
        {ai.canHear ? "" : ", but this browser cannot give it your words"}
      </span>
    </span>
  );
}
