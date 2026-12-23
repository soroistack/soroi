import { buttonVariants } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useTRPC } from "~/platform/trpc-client";

export function ThreadEmpty() {
  const trpc = useTRPC();
  const { data: counts } = useSuspenseQuery(trpc.threads.counts.queryOptions());
  if (counts.messages > 0)
    return (
      <p className="text-fg-subtle m-auto px-6 text-sm">
        Pick a mail to read it here.
      </p>
    );
  return (
    <div className="m-auto flex max-w-md flex-col items-start gap-4 px-6">
      <h1 className="font-display text-title font-medium tracking-tight">
        Bring your Gmail here
      </h1>
      <p className="text-fg-muted">
        Let Gmail forward new mail to your Soroi address, connect it for
        sending, and import your old mail from Google Takeout. Gmail keeps its
        own copy of everything.
      </p>
      <Link to="/settings" className={buttonVariants({ variant: "primary" })}>
        Set up mail
      </Link>
    </div>
  );
}
