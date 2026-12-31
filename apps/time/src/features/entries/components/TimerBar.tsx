import type { EntryRow } from "~/features/entries/server/service";
import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { Play, Square } from "lucide-react";
import { toast } from "sonner";
import { useNow } from "~/features/clock/components/use-now";
import { formatClock } from "~/features/clock/duration";
import { ManualEntryForm } from "~/features/entries/components/ManualEntryForm";
import { RecentWork } from "~/features/entries/components/RecentWork";
import { useRefresh } from "~/features/entries/components/use-refresh";
import { ProjectSelect } from "~/features/projects/components/ProjectSelect";
import { useTRPC } from "~/platform/trpc-client";

export function TimerBar({
  running,
  recent,
}: {
  running: EntryRow | null;
  recent: { description: string; projectId: string | null }[];
}) {
  const trpc = useTRPC();
  const refresh = useRefresh();
  const [mode, setMode] = useState<"timer" | "manual">("timer");
  const [description, setDescription] = useState(running?.description ?? "");
  const [projectId, setProjectId] = useState(running?.projectId ?? null);
  const now = useNow(running !== null);
  const onError = (error: { message: string }) => toast.error(error.message);
  const start = useMutation(
    trpc.entries.start.mutationOptions({ onSuccess: refresh, onError }),
  );
  const stop = useMutation(
    trpc.entries.stop.mutationOptions({ onSuccess: refresh, onError }),
  );
  const update = useMutation(
    trpc.entries.update.mutationOptions({ onSuccess: refresh, onError }),
  );

  function saveRunning(change: {
    description?: string;
    projectId?: string | null;
  }) {
    if (!running) return;
    update.mutate({ entryId: running.id, ...change });
  }

  function toggle() {
    if (running) stop.mutate();
    else start.mutate({ description, projectId });
  }

  const busy = start.isPending || stop.isPending;
  return (
    <section className="flex flex-col gap-3">
      <div className="rounded-panel border-line-strong bg-surface shadow-highlight flex flex-col gap-3 border p-3 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="How to add time"
            className="bg-raised/70 rounded-control flex p-0.5 text-sm"
          >
            {(
              [
                ["timer", "Timer"],
                ["manual", "Add by hand"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={mode === id}
                onClick={() => setMode(id)}
                disabled={id === "manual" && running !== null}
                className={cn(
                  "rounded-chip cursor-pointer px-3 py-1 transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                  mode === id
                    ? "bg-surface text-fg shadow-sm"
                    : "text-fg-muted hover:text-fg",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          {running ? (
            <span className="text-accent flex items-center gap-2 text-sm font-medium">
              <span className="bg-accent size-2 animate-pulse rounded-full" />
              Running
            </span>
          ) : null}
        </div>
        {mode === "manual" && !running ? (
          <ManualEntryForm />
        ) : (
          <form
            className="flex flex-col gap-3 sm:flex-row sm:items-center"
            onSubmit={(event) => {
              event.preventDefault();
              toggle();
            }}
          >
            <input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              onBlur={() => {
                if (running && description.trim() !== running.description) {
                  saveRunning({ description });
                }
              }}
              placeholder="What are you working on?"
              aria-label="Description"
              maxLength={500}
              className={cn(inputClasses, "h-11 text-base sm:flex-1")}
            />
            <ProjectSelect
              value={projectId}
              onChange={(value) => {
                setProjectId(value);
                saveRunning({ projectId: value });
              }}
              aria-label="Project"
              className="h-11 sm:w-56"
            />
            <div className="flex items-center gap-3">
              <span
                suppressHydrationWarning
                className={cn(
                  "w-24 text-right font-mono text-lg tabular-nums sm:w-28 sm:text-xl",
                  running ? "text-fg" : "text-fg-subtle",
                )}
              >
                {formatClock(running ? now - running.startedAt.getTime() : 0)}
              </span>
              <Button
                type="submit"
                variant={running ? "danger" : "primary"}
                disabled={busy}
                className="h-11 w-28"
              >
                {running ? (
                  <>
                    <Square className="fill-current" /> Stop
                  </>
                ) : (
                  <>
                    <Play className="fill-current" /> Start
                  </>
                )}
              </Button>
            </div>
          </form>
        )}
      </div>
      {!running && mode === "timer" && recent.length ? (
        <RecentWork
          items={recent}
          disabled={busy}
          onPick={(item) => start.mutate(item)}
        />
      ) : null}
    </section>
  );
}
