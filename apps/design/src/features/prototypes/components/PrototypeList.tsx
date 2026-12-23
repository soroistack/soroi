import { useState } from "react";
import { ListFilter, matchesText } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ConnectAgent } from "~/features/prototypes/components/ConnectAgent";
import { PrototypeCard } from "~/features/prototypes/components/PrototypeCard";
import { useTRPC } from "~/platform/trpc-client";

export function PrototypeList() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.prototypes.list.queryOptions());
  const empty = data.own.length === 0 && data.shared.length === 0;
  const [query, setQuery] = useState("");
  const matches = (board: (typeof data.own)[number]) =>
    matchesText(query, board.title);
  const own = data.own.filter(matches);
  const shared = data.shared.filter(matches);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-10 sm:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-title font-semibold tracking-tight">Boards</h1>
          <p className="text-fg-muted text-sm">
            Screens your agent designed, side by side. Open a board to look
            around with the people you share it with.
          </p>
        </div>
        {empty ? null : (
          <ListFilter
            value={query}
            onChange={setQuery}
            placeholder="Filter boards"
          />
        )}
      </div>

      {empty ? <ConnectAgent /> : null}

      {!empty && own.length === 0 && shared.length === 0 ? (
        <p className="text-fg-subtle text-sm">No board matches the filter.</p>
      ) : null}

      {own.length > 0 ? (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {own.map((board) => (
            <li key={board.id}>
              <PrototypeCard prototype={board} />
            </li>
          ))}
        </ul>
      ) : null}

      {shared.length > 0 ? (
        <section className="flex flex-col gap-4">
          <h2 className="text-fg-muted text-sm font-medium">Shared with you</h2>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {shared.map((board) => (
              <li key={board.id}>
                <PrototypeCard prototype={board} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {empty ? null : <ConnectAgent />}
    </main>
  );
}
