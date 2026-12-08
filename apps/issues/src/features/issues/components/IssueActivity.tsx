import type { Editor } from "@tiptap/react";
import type { IssueDetail, Lookups } from "~/features/issues/use-board-data";
import { useRef, useState } from "react";
import { DictateButton } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RichTextEditor } from "~/features/editor/components/RichTextEditor";
import { insertDictation } from "~/features/editor/insert-dictation";
import { timeline } from "~/features/issues/activity";
import { ActivityEvent } from "~/features/issues/components/ActivityEvent";
import { CommentItem } from "~/features/issues/components/CommentItem";
import { HiddenEvents } from "~/features/issues/components/HiddenEvents";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { FormError } from "~/ui/FormError";

export function IssueActivity({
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
  const [body, setBody] = useState("");
  const editor = useRef<Editor | null>(null);
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set());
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
    <section aria-labelledby="activity" className="flex flex-col gap-4 pt-4">
      <h2 id="activity" className="text-sm font-semibold">
        Activity
      </h2>
      <ol className="flex flex-col gap-4">
        <ActivityEvent
          lookup={lookup}
          event={{
            id: "created",
            actorId: issue.creatorId,
            kind: "created",
            from: null,
            to: null,
            createdAt: issue.createdAt,
          }}
        />
        {timeline(issue.events, issue.comments).flatMap((item) => {
          if (item.type === "comment") {
            const c = item.comment;
            return (
              <CommentItem
                key={c.id}
                comment={c}
                lookup={lookup}
                canDelete={c.authorId === viewerId || canManage}
                onDelete={() => remove.mutate({ id: c.id })}
              />
            );
          }
          if (item.type === "event") {
            return (
              <ActivityEvent
                key={item.event.id}
                event={item.event}
                lookup={lookup}
              />
            );
          }
          const first = item.events[0]?.id ?? "";
          if (shown.has(first)) {
            return item.events.map((event) => (
              <ActivityEvent key={event.id} event={event} lookup={lookup} />
            ));
          }
          return (
            <HiddenEvents
              key={`hidden-${first}`}
              kinds={item.events.map((e) => e.kind)}
              onShow={() => setShown(new Set(shown).add(first))}
            />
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
          className="bg-raised/60 rounded-control focus-within:bg-selected min-h-20 px-3 py-2 transition-colors"
          editorRef={editor}
        />
        <FormError message={add.error?.message ?? ""} />
        <div className="flex justify-between">
          <DictateButton
            onText={(text) =>
              editor.current && insertDictation(editor.current, text)
            }
          />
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
