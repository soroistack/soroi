import type { ResultGroup } from "~/features/newsletters/newsletter-status";
import { useState } from "react";
import { ListFilter } from "@soroi/ui";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

const SHOWN = 200;

export function PeopleList({
  newsletterId,
  group,
  isMoving,
}: {
  newsletterId: string;
  group: ResultGroup | "unsubscribed";
  isMoving: boolean;
}) {
  const trpc = useTRPC();
  const [query, setQuery] = useState("");
  const { data: people = [] } = useQuery({
    ...trpc.newsletters.recipients.queryOptions({
      id: newsletterId,
      group,
      query,
    }),
    placeholderData: keepPreviousData,
    refetchInterval: isMoving ? 2_000 : false,
  });
  return (
    <section className="flex flex-col gap-4">
      <ListFilter
        value={query}
        onChange={setQuery}
        placeholder="Find a person"
      />
      <ul className="flex flex-col text-sm">
        {people.map((item) => (
          <li key={item.id} className="flex flex-wrap gap-x-4 py-1.5">
            <span>{item.address}</span>
            <span className="text-fg-muted">{item.reason}</span>
          </li>
        ))}
      </ul>
      {people.length === SHOWN ? (
        <p className="text-fg-muted text-sm">
          The first {SHOWN} people. Search to find somebody else.
        </p>
      ) : null}
    </section>
  );
}
