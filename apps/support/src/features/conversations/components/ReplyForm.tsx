import type { ConversationView } from "~/features/conversations/server/service";
import { Button, cn, inputClasses, noAutofill } from "@soroi/ui";

export function ReplyForm({
  conversation,
  body,
  pending,
  onBody,
  onSend,
}: {
  conversation: ConversationView;
  body: string;
  pending: boolean;
  onBody: (body: string) => void;
  onSend: (close: boolean) => void;
}) {
  const hint =
    conversation.channel === "email"
      ? `Goes by e-mail to ${conversation.customerEmail}.`
      : conversation.customerEmail
        ? `Shows in the chat. Goes by e-mail to ${conversation.customerEmail} if the chat is closed.`
        : "Shows in the chat. The visitor left no e-mail.";
  return (
    <form
      className="bg-surface/40 px-4 py-3 sm:px-6"
      onSubmit={(event) => {
        event.preventDefault();
        onSend(false);
      }}
    >
      <div className="mx-auto flex max-w-3xl flex-col gap-2">
        <textarea
          {...noAutofill}
          value={body}
          onChange={(event) => onBody(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              onSend(false);
            }
          }}
          rows={3}
          placeholder="Write an answer"
          aria-label="Answer"
          className={cn(inputClasses, "resize-y py-2 leading-6")}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-fg-subtle text-caption">{hint}</p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!body.trim() || pending}
              onClick={() => onSend(true)}
            >
              Send and close
            </Button>
            <Button
              type="submit"
              size="sm"
              variant="primary"
              loading={pending}
              disabled={!body.trim()}
              title="Ctrl Enter"
            >
              Send
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
