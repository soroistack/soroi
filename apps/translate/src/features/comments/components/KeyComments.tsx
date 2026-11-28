import type { KeyCommentRow } from "~/features/translations/translation-types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CommentItem } from "~/features/comments/components/CommentItem";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Textarea } from "~/ui/Textarea";

export function KeyComments({
  slug,
  keyName,
  comments,
}: {
  slug: string;
  keyName: string;
  comments: KeyCommentRow[];
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: trpc.translations.key.queryKey({ project: slug, key: keyName }),
    });
  const add = useMutation(
    trpc.comments.add.mutationOptions({
      onSuccess: refresh,
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useMutation(
    trpc.comments.remove.mutationOptions({
      onSuccess: refresh,
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <section className="border-line flex flex-col gap-3 border-t px-5 py-4">
      <h3 className="text-caption text-fg-muted font-medium">Comments</h3>
      {comments.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {comments.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              onDelete={() => remove.mutate({ project: slug, id: comment.id })}
            />
          ))}
        </ul>
      ) : null}
      <form
        key={comments.length}
        className="flex flex-col items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          add.mutate({
            project: slug,
            key: keyName,
            body: String(form.get("body") ?? ""),
          });
        }}
      >
        <Textarea
          name="body"
          aria-label="Comment"
          placeholder="Where does this text show? How long may it be?"
          className="min-h-16"
          required
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <Button type="submit" size="sm" loading={add.isPending}>
          Comment
        </Button>
      </form>
    </section>
  );
}
