import type { CopyInput } from "~/features/copies/copy";
import { useState } from "react";
import { Button, ConfirmButton, inputClasses } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { COPY_LIMITS, copyInputSchema } from "~/features/copies/copy";
import { useTRPC } from "~/platform/trpc-client";

export function CopyEditor({
  postId,
  copy,
  onDone,
}: {
  postId: string;
  copy: CopyInput & { id: string };
  onDone: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<CopyInput>({
    headline: copy.headline,
    body: copy.body,
    cta: copy.cta,
  });
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: trpc.posts.get.queryKey({ postId }),
    });
  const save = useMutation(
    trpc.posts.updateCopy.mutationOptions({
      onSuccess: async () => {
        await refresh();
        onDone();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useMutation(
    trpc.posts.deleteCopy.mutationOptions({
      onSuccess: refresh,
      onError: (error) => toast.error(error.message),
    }),
  );

  function submit() {
    const parsed = copyInputSchema.safeParse(draft);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check the copy.");
      return;
    }
    save.mutate({ postId, copyId: copy.id, copy: parsed.data });
  }

  const field = (name: keyof CopyInput, label: string, rows: number) => (
    <label className="flex flex-col gap-1">
      <span className="text-fg-subtle text-caption flex justify-between">
        {label}
        <span className="tabular-nums">
          {draft[name].length}/{COPY_LIMITS[name]}
        </span>
      </span>
      <textarea
        rows={rows}
        value={draft[name]}
        maxLength={COPY_LIMITS[name]}
        onChange={(event) => setDraft({ ...draft, [name]: event.target.value })}
        className={`${inputClasses} resize-none py-1.5`}
      />
    </label>
  );

  return (
    <form
      action={submit}
      className="rounded-control border-accent bg-surface flex flex-col gap-2 border p-3"
    >
      {field("headline", "Headline", 2)}
      {field("body", "Body", 3)}
      {field("cta", "Button", 1)}
      <div className="flex items-center gap-2 pt-1">
        <Button
          type="submit"
          size="sm"
          variant="primary"
          loading={save.isPending}
        >
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <ConfirmButton
          size="sm"
          variant="ghost"
          className="ml-auto"
          confirmLabel="Delete copy"
          onConfirm={() => remove.mutate({ postId, copyId: copy.id })}
        >
          Delete
        </ConfirmButton>
      </div>
    </form>
  );
}
