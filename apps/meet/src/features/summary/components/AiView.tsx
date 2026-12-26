import type { AiSummary } from "~/features/summary/components/use-ai-summary";
import { X } from "lucide-react";
import { ConnectAgent } from "~/features/summary/components/ConnectAgent";
import { LanguageSelect } from "~/features/summary/components/LanguageSelect";
import { Whiteboard } from "~/features/summary/components/Whiteboard";

// What the AI does right now: its whiteboard and its summary.
export function AiView({ ai, code }: { ai: AiSummary; code: string }) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 xl:flex-row">
      <Whiteboard board={ai.board} className="min-h-48 flex-1" />
      <aside
        aria-label="AI summary"
        className="bg-surface rounded-panel flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 xl:max-w-96"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-medium tracking-tight">
            AI summary
          </h2>
          <button
            type="button"
            onClick={ai.toggleOpen}
            aria-label="Close"
            className="rounded-chip text-fg-muted hover:bg-raised hover:text-fg grid size-8 shrink-0 cursor-pointer place-items-center transition-colors"
          >
            <X className="size-4" />
          </button>
        </div>
        {ai.summary ? (
          <p
            className="wrap-anywhere whitespace-pre-wrap"
            data-testid="ai-summary"
          >
            {ai.summary}
          </p>
        ) : ai.agent ? (
          <p className="text-fg-muted text-sm">
            The AI listens. Its summary shows here.
          </p>
        ) : null}
        {ai.agent ? null : <ConnectAgent code={code} />}
        <div className="mt-auto">
          <LanguageSelect value={ai.language} onChange={ai.setLanguage} />
        </div>
      </aside>
    </div>
  );
}
