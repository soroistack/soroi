import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Tag, X } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

// Labels are what search finds: "dog", "beach", "birthday". People add them here, agents over MCP.
export function LabelsEditor({ id, labels }: { id: string; labels: string[] }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const save = useMutation(
    trpc.media.updateInfo.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(),
      onError: (error) => toast.error(error.message),
    }),
  );
  const set = (next: string[]) => save.mutate({ id, labels: next });
  return (
    <div className="border-line-strong bg-raised/50 rounded-control focus-within:border-accent/70 flex flex-wrap items-center gap-1.5 border p-1.5">
      <Tag className="text-fg-subtle ml-1 size-3.5" />
      {labels.map((label) => (
        <span
          key={label}
          className="bg-surface border-line rounded-chip flex items-center gap-1 border py-0.5 pr-1 pl-2 text-sm"
        >
          {label}
          <button
            type="button"
            onClick={() => set(labels.filter((item) => item !== label))}
            aria-label={`Remove ${label}`}
            className="text-fg-subtle hover:text-fg cursor-pointer"
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if ((event.key === "Enter" || event.key === ",") && text.trim()) {
            event.preventDefault();
            set([...labels, text]);
            setText("");
          } else if (event.key === "Backspace" && !text && labels.length) {
            set(labels.slice(0, -1));
          }
        }}
        placeholder={labels.length ? "" : "Add labels"}
        aria-label="Add a label"
        className="h-7 min-w-24 flex-1 bg-transparent px-1 text-sm outline-none"
      />
    </div>
  );
}
