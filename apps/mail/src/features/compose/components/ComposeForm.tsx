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
import { FromField } from "~/features/compose/components/FromField";
import { useDraftContent } from "~/features/compose/components/use-draft-content";
import { boxName } from "~/features/mailbox/box-name";
import { noAutofill } from "~/features/shell/look";
import { focusPage } from "~/features/shortcuts/bindings";
import { KeyHint } from "~/features/shortcuts/components/KeyHint";
import { useKeys } from "~/features/shortcuts/use-keys";
import { useTRPC } from "~/platform/trpc-client";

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
  onSentAndDone?: () => void;
  onDeleted?: () => void;
  onChange?: (content: DraftView["content"]) => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { box } = draft;
  const { data: boxes } = useSuspenseQuery(trpc.mailbox.list.queryOptions());
  const { content, from, change, changeFrom, dropSave, saving } =
    useDraftContent(draft, onChange);
  const sender = boxes.find((item) => item.box === from);
  const [copies, setCopies] = useState(
    Boolean(draft.content.cc || draft.content.bcc),
  );
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries(trpc.drafts.list.pathFilter()),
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
  const canSend = Boolean(sender?.sends);
  const submit = (after?: () => void) => {
    if (send.isPending) return;
    if (!canSend) {
      toast.error("Connect this address to Gmail first. Mail goes out there.");
      return;
    }
    dropSave();
    afterSend.current = after;
    send.mutate({ box, id: draft.id, content, from });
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
      {boxes.length > 1 ? (
        <FromField boxes={boxes} value={from} onChange={changeFrom} />
      ) : null}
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
          {...noAutofill}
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
          "placeholder:text-fg-subtle text-mail field-sizing-content min-h-48 resize-none px-3 py-2 outline-none",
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
              {boxes.length > 1 ? null : `From ${sender?.address}. `}
              {saving ? "Saving" : "Draft saved."}
            </>
          ) : (
            <Link
              to="/mail/$box/settings/setup"
              params={{ box: boxName(from) }}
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
