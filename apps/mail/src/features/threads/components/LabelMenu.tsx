import type { ThreadView } from "~/features/threads/server/service";
import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Tag } from "lucide-react";
import { toast } from "sonner";
import { useUpdateThreads } from "~/features/threads/components/use-update-threads";
import { useTRPC } from "~/platform/trpc-client";

export function LabelMenu({ thread }: { thread: ThreadView }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: labels } = useSuspenseQuery(trpc.threads.labels.queryOptions());
  const { update } = useUpdateThreads();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const create = useMutation(
    trpc.threads.createLabel.mutationOptions({
      onSuccess: async (label) => {
        setName("");
        await queryClient.invalidateQueries(trpc.threads.labels.pathFilter());
        update.mutate({ ids: [thread.id], addLabels: [label.id] });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const own = new Set(thread.labels.map((label) => label.id));
  return (
    <div
      className="relative"
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <Button
        size="sm"
        variant="ghost"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Tag />
        {thread.labels.length > 0
          ? thread.labels.map((label) => label.name).join(", ")
          : "Label"}
      </Button>
      {open ? (
        <div className="bg-surface shadow-menu rounded-control animate-pop-in absolute top-full right-0 z-20 mt-1 flex w-60 flex-col gap-1 p-2 sm:right-auto sm:left-0">
          <div className="flex max-h-64 flex-col overflow-y-auto">
            {labels.map((label) => (
              <label
                key={label.id}
                className="hover:bg-raised rounded-chip flex cursor-pointer items-center gap-2.5 px-2 py-1.5 text-sm transition-colors"
              >
                <input
                  type="checkbox"
                  checked={own.has(label.id)}
                  onChange={(event) =>
                    update.mutate({
                      ids: [thread.id],
                      [event.target.checked ? "addLabels" : "removeLabels"]: [
                        label.id,
                      ],
                    })
                  }
                  className="accent-accent size-4"
                />
                <span className="min-w-0 truncate">{label.name}</span>
              </label>
            ))}
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (name.trim()) create.mutate({ name });
            }}
          >
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="New label, then Enter"
              aria-label="New label"
              maxLength={100}
              className={cn(inputClasses, "h-9")}
            />
          </form>
        </div>
      ) : null}
    </div>
  );
}
