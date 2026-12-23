import type { DraftView } from "~/features/compose/server/service";
import { useState } from "react";
import { Button, ConfirmButton, cn, inputClasses } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AddressField } from "~/features/compose/components/AddressField";
import { DraftFiles } from "~/features/compose/components/DraftFiles";
import { useDraftContent } from "~/features/compose/components/use-draft-content";
import { useTRPC } from "~/platform/trpc-client";

export function ComposeForm({
  draft,
  inThread = false,
}: {
  draft: DraftView;
  inThread?: boolean;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: setup } = useSuspenseQuery(trpc.mailbox.setup.queryOptions());
  const { content, change, dropSave, saving } = useDraftContent(draft);
  const [copies, setCopies] = useState(
    Boolean(draft.content.cc || draft.content.bcc),
  );
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries(trpc.drafts.pathFilter()),
      queryClient.invalidateQueries(trpc.threads.pathFilter()),
    ]);
  const send = useMutation(
    trpc.drafts.send.mutationOptions({
      onSuccess: async ({ threadId }) => {
        toast.success("Sent.");
        if (!inThread)
          await (threadId
            ? navigate({ to: "/mail/$threadId", params: { threadId } })
            : navigate({ to: "/mail" }));
        await refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useMutation(
    trpc.drafts.delete.mutationOptions({
      onSuccess: async () => {
        if (!inThread) await navigate({ to: "/mail/drafts" });
        await refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const canSend = setup.google !== null && !setup.google.lost;
  const submit = () => {
    if (send.isPending || !canSend) return;
    dropSave();
    send.mutate({ id: draft.id, content });
  };
  return (
    <form
      className="bg-surface/70 rounded-panel flex flex-col gap-2 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          submit();
        }
      }}
    >
      <AddressField
        label="To"
        value={content.to}
        onChange={(to) => change({ to })}
        autoFocus={!inThread && !content.to}
      />
      {copies ? (
        <>
          <AddressField
            label="Cc"
            value={content.cc}
            onChange={(cc) => change({ cc })}
          />
          <AddressField
            label="Bcc"
            value={content.bcc}
            onChange={(bcc) => change({ bcc })}
          />
        </>
      ) : (
        <Button
          size="sm"
          variant="ghost"
          className="self-start"
          onClick={() => setCopies(true)}
        >
          Add Cc or Bcc
        </Button>
      )}
      {inThread ? null : (
        <input
          value={content.subject}
          onChange={(event) => change({ subject: event.target.value })}
          placeholder="Subject"
          aria-label="Subject"
          maxLength={1000}
          className={cn(inputClasses, "h-10 font-medium")}
        />
      )}
      <textarea
        value={content.text}
        onChange={(event) => change({ text: event.target.value })}
        autoFocus={inThread}
        onFocus={(event) => {
          if (event.target.selectionStart === event.target.value.length)
            event.target.setSelectionRange(0, 0);
        }}
        rows={10}
        placeholder="Write your mail"
        aria-label="Text"
        className={cn(
          inputClasses,
          "resize-y py-3 leading-6",
          !inThread && "md:min-h-112",
        )}
      />
      <DraftFiles draft={draft} />
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button
          type="submit"
          variant="primary"
          loading={send.isPending}
          disabled={!canSend}
          title="Ctrl Enter"
        >
          <Send />
          Send
        </Button>
        <p className="text-fg-subtle text-caption order-last w-full min-w-0 wrap-anywhere sm:order-none sm:w-auto sm:flex-1">
          {canSend ? (
            <>
              From {setup.google?.email}. {saving ? "Saving" : "Draft saved."}
            </>
          ) : (
            <Link
              to="/settings"
              className="text-accent hover:text-fg underline underline-offset-2 transition-colors"
            >
              Connect Gmail to send
            </Link>
          )}
        </p>
        <ConfirmButton
          size="sm"
          variant="ghost"
          confirmLabel="Delete draft"
          loading={remove.isPending}
          onConfirm={() => {
            dropSave();
            remove.mutate({ id: draft.id });
          }}
        >
          <Trash2 />
          Delete draft
        </ConfirmButton>
      </div>
    </form>
  );
}
