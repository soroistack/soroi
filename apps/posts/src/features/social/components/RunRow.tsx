import type { RunState } from "~/features/social/social";
import type { SocialRunData } from "~/platform/router-types";
import { cn } from "@soroi/ui";
import { formatRelative } from "~/ui/format-relative";

const states: Record<RunState, { label: string; className: string }> = {
  running: { label: "Running", className: "text-accent" },
  done: { label: "Done", className: "text-good" },
  failed: { label: "Failed", className: "text-danger" },
  stopped: { label: "Stopped without finishing", className: "text-warn" },
};

const time = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
});

export function RunRow({ run, open }: { run: SocialRunData; open: boolean }) {
  const state = states[run.state];
  return (
    <li className="px-5 py-3">
      <details open={open}>
        <summary className="cursor-pointer text-sm">
          <span className={cn("font-medium", state.className)}>
            {state.label}
          </span>
          <span suppressHydrationWarning className="text-fg-subtle">
            {" "}
            · {run.brand} · {formatRelative(run.startedAt, new Date())} ·{" "}
            {run.agentName} ·{" "}
            {run.items === 1 ? "1 found" : `${run.items} found`}
          </span>
          {run.summary ? (
            <span className="text-fg-muted mt-1 block">{run.summary}</span>
          ) : null}
        </summary>
        {run.steps.length > 0 ? (
          <ol className="mt-3 flex flex-col gap-1.5 text-sm">
            {run.steps.map((step) => (
              <li key={step.at} className="flex gap-3">
                <time
                  dateTime={step.at}
                  suppressHydrationWarning
                  className="text-fg-subtle shrink-0 tabular-nums"
                >
                  {time.format(new Date(step.at))}
                </time>
                <span className="text-fg-muted min-w-0 break-words">
                  {step.text}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-fg-subtle mt-3 text-sm">No steps yet.</p>
        )}
      </details>
    </li>
  );
}
