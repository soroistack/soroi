import { Clock } from "lucide-react";

export function ReplyClosed({ text, draft }: { text: string; draft: string }) {
  return (
    <div className="bg-surface/40 px-4 py-3 sm:px-6">
      <div className="mx-auto flex max-w-3xl flex-col gap-2">
        <p
          role="status"
          className="bg-raised rounded-control flex items-start gap-2 px-3 py-2.5 text-sm"
        >
          <Clock className="text-fg-muted mt-0.5 size-4 shrink-0" />
          {text}
        </p>
        {draft ? (
          <p className="text-fg-muted px-3 text-sm whitespace-pre-wrap">
            Your unsent answer: {draft}
          </p>
        ) : null}
      </div>
    </div>
  );
}
