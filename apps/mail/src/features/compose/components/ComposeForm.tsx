import type { DraftView } from "~/features/compose/server/service";
import { useRef, useState } from "react";
import { Button, cn, ConfirmButton } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AddressField } from "~/features/compose/components/AddressField";
import { DraftFiles } from "~/features/compose/components/DraftFiles";
import { useDraftContent } from "~/features/compose/components/use-draft-content";
import { useBox } from "~/features/mailbox/components/use-box";
import { focusPage } from "~/features/shortcuts/bindings";
import { KeyHint } from "~/features/shortcuts/components/KeyHint";
import { useKeys } from "~/features/shortcuts/use-keys";
import { useTRPC } from "~/platform/trpc-client";

/** The person writes above the quote. */
function startWriting(field: HTMLTextAreaElement | null) {
  field?.focus();
  field?.setSelectionRange(0, 0);
  field?.form?.scrollIntoView({ block: "nearest" });
}

export function ComposeForm({
  draft,
  inThread = false,
  autoFocus = false,
  onSent,
  onSentAndDone,
  onDeleted,
  onChange,
}: {
  draft: DraftView;
  inThread?: boolean;
  autoFocus?: boolean;
  onSent?: () => void;
  /** After Send with archive. Only an answer has a thread to archive. */
  onSentAndDone?: () => void;
  onDeleted?: () => void;
  onChange?: (content: DraftView["content"]) => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const box = useBox();
  const { data: setup } = useSuspenseQuery(
    trpc.mailbox.setup.queryOptions({ box }),
  );
  const { content, change, dropSave, saving } = useDraftContent(
    draft,
    onChange,
  );
  const [copies, setCopies] = useState(
    Boolean(draft.content.cc || draft.content.bcc),
  );
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries(trpc.drafts.pathFilter()),
      queryClient.invalidateQueries(trpc.threads.pathFilter()),
    ]);
  const afterSend = useRef<(() => void) | undefined>(undefined);
  const send = useMutation(
    trpc.drafts.send.mutationOptions({
      onSuccess: () => {
        toast.success("Sent.");
        focusPage();
        afterSend.current?.();
        return refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useMutation(
    trpc.drafts.delete.mutationOptions({
      onSuccess: () => {
        toast.success("Draft deleted.");
        onDeleted?.();
        focusPage();
        return refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const canSend = setup.google !== null && !setup.google.lost;
  const submit = (after?: () => void) => {
    if (send.isPending) return;
    if (!canSend) {
      toast.error("Connect Gmail in Settings first. Mail is sent through it.");
      return;
    }
    dropSave();
    afterSend.current = after;
    send.mutate({ box, id: draft.id, content });
  };
  const discard = () => {
    if (remove.isPending) return;
    dropSave();
    remove.mutate({ box, id: draft.id });
  };
  useKeys({
    send: () => submit(onSent),
    sendArchive: onSentAndDone && (() => submit(onSentAndDone)),
    copies: () => setCopies(true),
    discard,
  });
  return (
    <form
      data-answer={inThread || undefined}
      className={cn(
        "bg-surface/70 rounded-panel flex flex-col gap-1 p-2 sm:p-3",
        inThread && "mt-3",
      )}
      onSubmit={(event) => {
        event.preventDefault();
        submit(onSent);
      }}
    >
      <div className="flex items-start gap-1">
        <div className="flex min-w-0 flex-1 flex-col">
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
          ) : null}
        </div>
        {copies ? null : (
          <Button size="sm" variant="ghost" onClick={() => setCopies(true)}>
            Cc, Bcc
          </Button>
        )}
      </div>
      {inThread ? null : (
        <input
          value={content.subject}
          onChange={(event) => change({ subject: event.target.value })}
          placeholder="Subject"
          aria-label="Subject"
          maxLength={1000}
          className="focus:bg-accent/12 rounded-control placeholder:text-fg-subtle h-11 px-3 text-lg font-medium transition-colors outline-none"
        />
      )}
      <textarea
        ref={autoFocus ? startWriting : undefined}
        value={content.text}
        onChange={(event) => change({ text: event.target.value })}
        placeholder="Write your mail"
        aria-label="Text"
        className={cn(
          "placeholder:text-fg-subtle field-sizing-content min-h-48 resize-none px-3 py-2 text-sm leading-6 outline-none",
          !inThread && "md:min-h-96",
        )}
      />
      <div className="flex flex-wrap items-center gap-1">
        <Button
          type="submit"
          variant="primary"
          size="sm"
          loading={send.isPending}
          disabled={!canSend}
          className="mr-1"
        >
          <Send />
          Send
          <KeyHint id="send" />
        </Button>
        <DraftFiles draft={draft} />
        <ConfirmButton
          size="sm"
          variant="ghost"
          confirmLabel="Delete draft"
          loading={remove.isPending}
          onConfirm={discard}
          aria-label="Delete draft"
        >
          <Trash2 />
          <KeyHint id="discard" />
        </ConfirmButton>
        <p className="text-fg-subtle text-caption ml-auto min-w-0 px-2 wrap-anywhere">
          {canSend ? (
            <>
              From {setup.google?.email}. {saving ? "Saving" : "Draft saved."}
            </>
          ) : (
            <Link
              to="/mail/$box/settings"
              params={{ box: String(box) }}
              className="text-accent hover:text-fg underline underline-offset-2 transition-colors"
            >
              Connect Gmail to send
            </Link>
          )}
        </p>
      </div>
    </form>
  );
}
