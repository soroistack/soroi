import { useState } from "react";
import { appUrl } from "@soroi/suite/urls";
import { Button } from "@soroi/ui";
import { Check, Copy, Sparkles } from "lucide-react";
import { LABEL_PROMPT } from "~/features/search/agent-prompt";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// Photos runs no model of its own. The person's agent labels photos over MCP, so search finds "dog".
export function AgentPrompt({
  total,
  labeled,
  compact = false,
}: {
  total: number;
  labeled: number;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  if (total === 0 || labeled >= total) return null;
  const copy = () =>
    void navigator.clipboard
      .writeText(LABEL_PROMPT)
      .then(() => setCopied(true));
  if (compact) {
    return (
      <p className="text-fg-muted flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <Sparkles className="text-accent size-4" />
        {total - labeled} photos have no labels yet, so search cannot find them
        by what is in them.
        <button
          type="button"
          onClick={copy}
          className="text-accent inline-flex cursor-pointer items-center gap-1 font-medium hover:underline"
        >
          {copied ? (
            <Check className="size-3.5" />
          ) : (
            <Copy className="size-3.5" />
          )}
          {copied ? "Copied" : "Copy the prompt for your agent"}
        </button>
      </p>
    );
  }
  return (
    <section className="rounded-panel border-line-strong bg-surface flex flex-col gap-3 border p-5">
      <div className="flex items-start gap-3">
        <Sparkles className="text-accent mt-0.5 size-5 shrink-0" />
        <div className="flex flex-col gap-1">
          <h2 className="font-medium">
            {total - labeled} of {total} photos have no labels yet
          </h2>
          <p className="text-fg-muted text-sm">
            Search finds what labels and descriptions say. Ask your own AI agent
            to look at the photos and write them. Connect it once in{" "}
            <a
              href={appUrl("account", SOROI_DOMAIN, "/agents")}
              className="text-accent hover:underline"
            >
              Soroi Account
            </a>
            , then paste this:
          </p>
        </div>
      </div>
      <pre className="rounded-control bg-raised text-caption text-fg-muted p-3 font-mono whitespace-pre-wrap">
        {LABEL_PROMPT}
      </pre>
      <div>
        <Button size="sm" onClick={copy}>
          {copied ? <Check /> : <Copy />}
          {copied ? "Copied" : "Copy prompt"}
        </Button>
      </div>
    </section>
  );
}
