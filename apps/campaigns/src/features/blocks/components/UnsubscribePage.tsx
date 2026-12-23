import type { UnsubscribeView } from "~/features/blocks/functions";
import { Button } from "@soroi/ui";

/** Works without JavaScript: the button posts a plain form to the same address. */
export function UnsubscribePage({ view }: { view: UnsubscribeView }) {
  const text = {
    ask: {
      title: `Stop mail from ${"fromName" in view ? view.fromName : ""}?`,
      body: `${"address" in view ? view.address : ""} gets no more newsletters. Receipts and other mail about your orders still come.`,
    },
    done: {
      title: "You are unsubscribed",
      body: `${"address" in view ? view.address : ""} gets no more newsletters from ${"fromName" in view ? view.fromName : ""}.`,
    },
    test: {
      title: "This was a test mail",
      body: "In the real one, people unsubscribe here.",
    },
    unknown: {
      title: "This link does not work",
      body: "It may be cut off. Copy the whole link from the mail and try again.",
    },
  }[view.state];
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-6 px-6 py-16">
      <div className="flex flex-col gap-3">
        <h1 className="font-display text-title font-medium tracking-tight text-balance">
          {text.title}
        </h1>
        <p className="text-fg-muted">{text.body}</p>
      </div>
      {view.state === "ask" ? (
        <form method="post">
          <input type="hidden" name="page" value="1" />
          <Button type="submit" variant="primary">
            Unsubscribe
          </Button>
        </form>
      ) : null}
    </main>
  );
}
