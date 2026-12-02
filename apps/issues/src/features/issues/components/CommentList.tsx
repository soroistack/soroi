import type { IssueDetail, Lookups } from "~/features/issues/use-board-data";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { displayName } from "~/features/accounts/accounts";
import { RichTextEditor } from "~/features/editor/components/RichTextEditor";
import { useTRPC } from "~/platform/trpc-client";
import { Avatar } from "~/ui/Avatar";
import { Button } from "~/ui/Button";
import { FormError } from "~/ui/FormError";
import { Icon } from "~/ui/Icon";
import { Markdown } from "~/ui/Markdown";
import { useNow } from "~/ui/now-context";
import { relativeTime } from "~/ui/relative-time";

export function CommentList({
  issue,
  lookup,
  viewerId,
  canManage,
}: {
  issue: IssueDetail;
  lookup: Lookups;
  viewerId: string;
  canManage: boolean;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const now = useNow();
  const [body, setBody] = useState("");
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: trpc.issues.get.queryKey({ ref: issue.identifier }),
      }),
      queryClient.invalidateQueries({ queryKey: trpc.issues.board.queryKey() }),
    ]);
  const add = useMutation(
    trpc.issues.comment.mutationOptions({
      onSuccess: async () => {
        setBody("");
        await refresh();
      },
    }),
  );
  const remove = useMutation(
    trpc.issues.deleteComment.mutationOptions({ onSuccess: refresh }),
  );
  const submit = () => {
    if (body.trim() && !add.isPending) add.mutate({ issueId: issue.id, body });
  };

  return (
    <section
      aria-labelledby="comments"
      className="border-line flex flex-col gap-4 border-t pt-6"
    >
      <h2 id="comments" className="text-sm font-semibold">
        Comments{" "}
        {issue.comments.length > 0 && (
          <span className="text-fg-subtle font-mono text-xs">
            {issue.comments.length}
          </span>
        )}
      </h2>
      <ol className="flex flex-col gap-4">
        {issue.comments.map((c) => {
          const author = lookup.member.get(c.authorId) ?? null;
          const mine = c.authorId === viewerId;
          return (
            <li key={c.id} className="group flex gap-3">
              <Avatar user={author} size="md" />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="flex items-center gap-2 text-xs">
                  <span className="text-fg font-medium">
                    {author ? displayName(author) : "Former member"}
                  </span>
                  <span className="text-fg-subtle">
                    {relativeTime(c.createdAt.getTime() / 1000, now)}
                    {c.edited && " · edited"}
                  </span>
                  {(mine || canManage) && (
                    <button
                      type="button"
                      aria-label="Delete comment"
                      onClick={() => {
                        if (window.confirm("Delete this comment?"))
                          remove.mutate({ id: c.id });
                      }}
                      className="rounded-chip text-fg-subtle hover:text-danger ml-auto grid size-6 cursor-pointer place-items-center opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                    >
                      <Icon name="trash" className="size-3.5" />
                    </button>
                  )}
                </p>
                <Markdown text={c.body} />
              </div>
            </li>
          );
        })}
      </ol>
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <RichTextEditor
          value={body}
          onChange={setBody}
          onSubmit={submit}
          placeholder="Leave a comment…"
          label="New comment"
          className="border-line bg-surface rounded-control focus-within:border-line-strong min-h-20 border px-3 py-2"
        />
        <FormError message={add.error?.message ?? ""} />
        <div className="flex justify-end">
          <Button
            type="submit"
            size="sm"
            disabled={!body.trim() || add.isPending}
          >
            {add.isPending ? "Sending…" : "Comment"}
          </Button>
        </div>
      </form>
    </section>
  );
}
