import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Markdown } from "~/features/markdown/components/Markdown";
import { dateTime } from "~/features/time/format";
import { useTRPC } from "~/platform/trpc-client";

const TEMPLATE = `## What happened

## Impact

## Cause

## Fix

## Follow-ups
`;

export function PostmortemSection({
  incidentId,
  title,
  postmortem,
  postmortemAt,
  zone,
}: {
  incidentId: string;
  title: string;
  postmortem: string | null;
  postmortemAt: Date | null;
  zone: string;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [copied, setCopied] = useState(false);
  const save = useMutation(
    trpc.incidents.savePostmortem.mutationOptions({
      onError: (error) => toast.error(error.message),
      onSuccess: async () => {
        setDraft(null);
        await queryClient.invalidateQueries({
          queryKey: trpc.incidents.pathKey(),
        });
      },
    }),
  );
  // The app has no AI of its own. The person's own agent writes the draft over MCP.
  const prompt = `Write the postmortem for the Soroi Status incident "${title}" (id ${incidentId}). Read it with status_get_incident, ask me what you need, then save it with status_write_postmortem.`;

  async function copyPrompt() {
    await navigator.clipboard.writeText(prompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-medium tracking-tight">
          Postmortem
        </h2>
        {postmortemAt && draft === null ? (
          <span className="text-fg-subtle text-caption">
            Saved {dateTime(postmortemAt, zone)}
          </span>
        ) : null}
      </div>
      {draft === null ? (
        postmortem ? (
          <div className="rounded-panel bg-surface/70 flex flex-col gap-4 p-5 sm:p-6">
            <Markdown text={postmortem} />
            <div>
              <Button size="sm" onClick={() => setDraft(postmortem)}>
                Edit postmortem
              </Button>
            </div>
          </div>
        ) : (
          <div className="rounded-panel bg-surface/70 flex flex-col gap-4 p-5 sm:p-6">
            <p className="text-fg-muted max-w-2xl">
              What happened, the impact, the cause, the fix and the follow-ups.
              It shows on the public incident page.
            </p>
            <div className="flex flex-col gap-2">
              <span className="text-caption font-medium">
                Let your agent draft it
              </span>
              <div className="rounded-control bg-raised/70 flex items-start gap-3 py-2 pr-2 pl-3">
                <p className="text-fg-muted text-caption min-w-0 flex-1 font-mono">
                  {prompt}
                </p>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={copyPrompt}
                  aria-label="Copy the prompt"
                >
                  {copied ? <Check /> : <Copy />}
                </Button>
              </div>
            </div>
            <div>
              <Button size="sm" onClick={() => setDraft(TEMPLATE)}>
                Write it here
              </Button>
            </div>
          </div>
        )
      ) : (
        <div className="rounded-panel bg-surface/70 flex flex-col gap-3 p-5 sm:p-6">
          <div className="flex gap-1">
            {(["Write", "Preview"] as const).map((label) => (
              <button
                key={label}
                type="button"
                onClick={() => setPreview(label === "Preview")}
                className={cn(
                  "rounded-chip text-caption h-8 cursor-pointer px-3",
                  preview === (label === "Preview")
                    ? "bg-raised text-fg font-medium"
                    : "text-fg-muted hover:text-fg",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          {preview ? (
            <Markdown
              text={draft || "Nothing to preview."}
              className="min-h-64"
            />
          ) : (
            <textarea
              className={`${inputClasses} min-h-64 py-2 font-mono`}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              aria-label="Postmortem in Markdown"
              autoFocus
            />
          )}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={save.isPending}
              onClick={() => save.mutate({ id: incidentId, markdown: draft })}
            >
              Save postmortem
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
