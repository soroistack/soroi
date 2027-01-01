import { buttonVariants } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useSearch } from "@tanstack/react-router";
import { addressTabs } from "~/features/mailbox/address-tabs";
import { ALL_BOXES, boxName } from "~/features/mailbox/box-name";
import { useBox } from "~/features/mailbox/components/use-box";
import { KeyHint } from "~/features/shortcuts/components/KeyHint";
import { useTRPC } from "~/platform/trpc-client";

const EMPTY = {
  sent: "You have sent nothing yet.",
  archive: "The archive is empty.",
  spam: "No spam. Mail from a sender you mark as spam comes here.",
  trash: "The trash is empty.",
};

export function EmptyList({ older }: { older: boolean }) {
  const trpc = useTRPC();
  const box = useBox();
  const { folder, label, q } = useSearch({ from: "/_app/mail/$box" });
  const { data: boxes } = useSuspenseQuery(trpc.mailbox.list.queryOptions());
  const { data: counts } = useSuspenseQuery(
    trpc.threads.counts.queryOptions({ box }),
  );
  if (q || label || folder)
    return (
      <p className="text-fg-subtle m-auto text-sm">
        {q
          ? older
            ? "Nothing in your newer mail."
            : "No mail matches."
          : label
            ? "No mail has this label."
            : EMPTY[folder!]}
      </p>
    );
  if (counts.messages === 0)
    return (
      <div className="m-auto flex max-w-md flex-col items-center gap-4 text-center">
        <h2 className="font-display text-title font-medium tracking-tight">
          Bring your Gmail here
        </h2>
        <p className="text-fg-muted">
          Gmail forwards your new mail to this address, and a Google Takeout
          file brings the old mail.
        </p>
        <Link
          to="/mail/$box/settings/setup"
          params={{ box: boxName(box || boxes[0]!.box) }}
          className={buttonVariants({ variant: "primary" })}
        >
          Set it up
        </Link>
      </div>
    );
  const next = addressTabs(boxes).find(
    (item) => item.box !== ALL_BOXES && item.box !== box && item.unread > 0,
  );
  return (
    <div className="m-auto flex flex-col items-center gap-3 text-center">
      <h2 className="font-display text-title font-medium tracking-tight">
        Inbox zero
      </h2>
      {next ? (
        <Link
          to="/mail/$box"
          params={{ box: boxName(next.box) }}
          className="text-fg-muted hover:text-fg flex items-center gap-2 transition-colors"
        >
          {next.unread} unread at {next.name}
          <KeyHint id={next.key} />
        </Link>
      ) : (
        <p className="text-fg-muted">Nothing waits for you.</p>
      )}
    </div>
  );
}
