import type { RefObject } from "react";
import type { MessageView } from "~/features/conversations/server/service";
import { noAutofill } from "@soroi/ui";
import { GREETING, INBOX_NAME } from "~/features/landing/demo-inbox";

// The chat of public/widget.js, with its texts, order and look.
export function ChatWindow({
  messages,
  closed = false,
  draft,
  onDraft,
  onSend,
  email,
  onEmail,
  onSaveEmail,
  list,
}: {
  messages: (Pick<MessageView, "id" | "author" | "body"> & { name: string })[];
  closed?: boolean;
  draft: string;
  onDraft: (draft: string) => void;
  onSend: () => void;
  // Null once the customer left an address.
  email: string | null;
  onEmail: (email: string) => void;
  onSaveEmail: () => void;
  list?: RefObject<HTMLDivElement | null>;
}) {
  return (
    <div className="support-chat">
      <div className="support-chat-head">
        <p className="support-chat-title">{INBOX_NAME}</p>
        <p className="support-chat-greet">{GREETING}</p>
      </div>
      <div ref={list} aria-live="polite" className="support-chat-list">
        {messages.length === 0 ? (
          <p className="support-chat-note">
            Write your question below. We answer here, and by e-mail if you
            leave your address.
          </p>
        ) : null}
        {messages.map((item, index) => (
          <div key={item.id} className="contents">
            {item.author === "team" &&
            messages[index - 1]?.author !== "team" ? (
              <p className="support-chat-who">{item.name}</p>
            ) : null}
            <p data-stop={item.id} data-author={item.author}>
              {item.body}
            </p>
          </div>
        ))}
        {closed ? (
          <p className="support-chat-note">
            This conversation is closed. Write again to start a new one.
          </p>
        ) : null}
        {messages.length > 0 && email !== null ? (
          <div className="support-chat-mail">
            <span>Leave your e-mail to get the answer there too.</span>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                onSaveEmail();
              }}
            >
              <input
                {...noAutofill}
                type="email"
                required
                placeholder="you@example.com"
                aria-label="Your e-mail"
                value={email}
                onChange={(event) => onEmail(event.target.value)}
              />
              <button type="submit">Save</button>
            </form>
          </div>
        ) : null}
      </div>
      <form
        className="support-chat-compose"
        onSubmit={(event) => {
          event.preventDefault();
          onSend();
        }}
      >
        <textarea
          {...noAutofill}
          rows={1}
          placeholder="Write a message"
          aria-label="Message"
          value={draft}
          onChange={(event) => onDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              onSend();
            }
          }}
        />
        <button type="submit" disabled={!draft.trim()}>
          Send
        </button>
      </form>
    </div>
  );
}
