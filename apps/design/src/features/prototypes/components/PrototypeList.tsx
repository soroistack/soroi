import { useSuspenseQuery } from "@tanstack/react-query";
import { NewPrototypeDialog } from "~/features/prototypes/components/NewPrototypeDialog";
import { PromptBlock } from "~/features/prototypes/components/PromptBlock";
import { PrototypeCard } from "~/features/prototypes/components/PrototypeCard";
import { accountUrl } from "~/platform/account-links";
import { useTRPC } from "~/platform/trpc-client";

const FIRST_PROMPT =
  "In Soroi Design, make 5 clearly different hero sections for my bakery's website: a sourdough bakery in Kalamaja, open from 8, with a Saturday market stall.";

export function PrototypeList() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.prototypes.list.queryOptions());
  const empty = data.own.length === 0 && data.shared.length === 0;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-10 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-title font-semibold tracking-tight">
            Prototypes
          </h1>
          <p className="text-fg-muted text-sm">
            Your agent makes the options as HTML. You compare, fix the small
            things by hand and share.
          </p>
        </div>
        <NewPrototypeDialog />
      </div>

      {empty ? (
        <section className="bg-surface rounded-panel flex flex-col gap-4 p-6">
          <h2 className="font-medium">Start from your agent</h2>
          <p className="text-fg-muted text-sm">
            Paste this into Claude Code or any agent connected to Soroi, and
            change it to what you need. The options show up here while it works.
          </p>
          <PromptBlock prompt={FIRST_PROMPT} />
          <a
            href={accountUrl("/agents")}
            className="text-accent text-sm hover:underline"
          >
            Connect your agent in Soroi Account
          </a>
        </section>
      ) : null}

      {data.own.length > 0 ? (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.own.map((prototype) => (
            <li key={prototype.id}>
              <PrototypeCard prototype={prototype} />
            </li>
          ))}
        </ul>
      ) : null}

      {data.shared.length > 0 ? (
        <section className="flex flex-col gap-4">
          <h2 className="text-fg-muted text-sm font-medium">Shared with you</h2>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.shared.map((prototype) => (
              <li key={prototype.id}>
                <PrototypeCard prototype={prototype} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
