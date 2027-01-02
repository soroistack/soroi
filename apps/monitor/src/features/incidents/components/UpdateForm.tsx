import type { FormEvent } from "react";
import type { AnyStatus, IncidentKind } from "~/features/incidents/statuses";
import { useState } from "react";
import { Button, inputClasses, useRetryId } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { STATUS_LABELS, statusesOf } from "~/features/incidents/statuses";
import { useTRPC } from "~/platform/trpc-client";

export function UpdateForm({
  incidentId,
  kind,
  status,
}: {
  incidentId: string;
  kind: IncidentKind;
  status: AnyStatus;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const retry = useRetryId();
  const [next, setNext] = useState<AnyStatus>(status);
  const [body, setBody] = useState("");
  const post = useMutation(
    trpc.incidents.postUpdate.mutationOptions({
      onError: (error) => toast.error(error.message),
      onSuccess: async () => {
        setBody("");
        retry.saved();
        await queryClient.invalidateQueries({
          queryKey: trpc.incidents.pathKey(),
        });
        await queryClient.invalidateQueries({
          queryKey: trpc.monitors.pathKey(),
        });
      },
    }),
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    post.mutate({
      id: incidentId,
      updateId: retry.idFor([next, body]),
      status: next,
      body,
    });
  }

  return (
    <form
      onSubmit={submit}
      className="rounded-panel bg-surface/70 flex flex-col gap-3 p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-medium">Post an update</h2>
        <div
          className="flex flex-wrap gap-1"
          role="radiogroup"
          aria-label="Status"
        >
          {statusesOf(kind).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={next === value}
              onClick={() => setNext(value)}
              className={
                next === value
                  ? "rounded-chip bg-accent text-accent-ink text-caption h-8 cursor-pointer px-3 font-medium"
                  : "rounded-chip text-fg-muted hover:bg-raised hover:text-fg text-caption h-8 cursor-pointer px-3"
              }
            >
              {STATUS_LABELS[value]}
            </button>
          ))}
        </div>
      </div>
      <textarea
        className={`${inputClasses} min-h-24 py-2`}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        placeholder={
          next === "resolved" || next === "completed"
            ? "Everything works again. We will post a postmortem."
            : "What do you know now, and what is next?"
        }
        required
        maxLength={5000}
        aria-label="Update text"
      />
      <div className="flex items-center justify-between gap-3">
        <span className="text-fg-subtle text-caption">
          Shows on the public status pages. Markdown works.
        </span>
        <Button
          type="submit"
          variant="primary"
          size="sm"
          loading={post.isPending}
        >
          Post update
        </Button>
      </div>
    </form>
  );
}
