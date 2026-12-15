import { PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Globe, Presentation } from "lucide-react";
import { NewDeckButton } from "~/features/decks/components/NewDeckButton";
import { deckTitle } from "~/features/decks/deck";
import { useTRPC } from "~/platform/trpc-client";
import { formatRelative } from "~/ui/format-relative";

export function DecksPage() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.decks.list.queryOptions());
  const count = data.decks.length;
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-10 sm:py-10">
      <PageHeader
        title="Decks"
        description={
          count === 0
            ? null
            : `${count} ${count === 1 ? "deck" : "decks"}, newest edit first.`
        }
        actions={<NewDeckButton />}
      />
      {count === 0 ? (
        <div className="rounded-panel bg-surface flex flex-col items-start gap-2 p-6">
          <p className="font-medium">Make your first deck</p>
          <p className="text-fg-muted text-sm">
            Pick a kind for each slide and write its words and numbers. Slides
            does the layout, the charts and the motion. Your own AI agent can
            draft a deck for you over MCP.
          </p>
        </div>
      ) : (
        <ul className="rounded-panel bg-surface flex flex-col overflow-hidden">
          {data.decks.map((row) => (
            <li key={row.id}>
              <Link
                to="/d/$deckId"
                params={{ deckId: row.id }}
                className="group hover:bg-raised/60 flex items-center gap-4 px-5 py-4 transition-colors"
              >
                <Presentation className="text-accent size-4 shrink-0" />
                <span className="group-hover:text-accent flex min-w-0 flex-1 items-center gap-2 font-medium transition-colors">
                  <span className="truncate">{deckTitle(row.title)}</span>
                  {row.shared ? (
                    <Globe
                      aria-label="Shared"
                      className="text-accent/80 size-3.5 shrink-0"
                    />
                  ) : null}
                </span>
                <span className="text-fg-subtle text-caption flex shrink-0 gap-3 tabular-nums">
                  <span className="hidden sm:inline">
                    {row.slides} {row.slides === 1 ? "slide" : "slides"}
                  </span>
                  {formatRelative(row.updatedAt, data.now)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
