import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

// Title and brief, edited in place. The brief is what agents read first.
export function PrototypeHeader({
  prototype,
  editable,
}: {
  prototype: { id: string; title: string; brief: string };
  editable: boolean;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState<string | null>(null);
  const [brief, setBrief] = useState<string | null>(null);
  const update = useMutation(
    trpc.prototypes.update.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: trpc.prototypes.get.queryKey({ prototypeId: prototype.id }),
        }),
      onError: (error) => toast.error(error.message),
    }),
  );

  if (!editable) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="text-title font-semibold tracking-tight">
          {prototype.title}
        </h1>
        {prototype.brief ? (
          <p className="text-fg-muted max-w-3xl text-sm whitespace-pre-wrap">
            {prototype.brief}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <input
        aria-label="Title"
        value={title ?? prototype.title}
        onChange={(event) => setTitle(event.target.value)}
        onBlur={() => {
          const next = title?.trim();
          setTitle(null);
          if (next && next !== prototype.title)
            update.mutate({ prototypeId: prototype.id, title: next });
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        className="text-title hover:bg-raised/60 focus:bg-raised rounded-control -mx-2 px-2 font-semibold tracking-tight outline-none"
      />
      <textarea
        aria-label="Brief"
        placeholder="Write the brief: what it is for, what must be in it, the mood. Your agent reads it."
        value={brief ?? prototype.brief}
        onChange={(event) => setBrief(event.target.value)}
        onBlur={() => {
          const next = brief;
          setBrief(null);
          if (next !== null && next.trim() !== prototype.brief)
            update.mutate({ prototypeId: prototype.id, brief: next.trim() });
        }}
        className="text-fg-muted placeholder:text-fg-subtle hover:bg-raised/60 focus:bg-raised rounded-control -mx-2 field-sizing-content max-w-3xl resize-none px-2 py-1 text-sm outline-none"
      />
    </div>
  );
}
