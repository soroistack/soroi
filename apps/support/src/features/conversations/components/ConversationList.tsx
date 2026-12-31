import { useEffect, useRef, useState } from "react";
import {
  cn,
  focusFindField,
  inputClasses,
  noAutofill,
  useFindShortcut,
} from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { ConversationRow } from "~/features/conversations/components/ConversationRow";
import { FilterTabs } from "~/features/conversations/components/FilterTabs";
import { useTRPC } from "~/platform/trpc-client";

export function ConversationList() {
  const trpc = useTRPC();
  const search = useSearch({ from: "/_app/inbox" });
  const navigate = useNavigate({ from: "/inbox" });
  const params = useParams({ strict: false });
  const { data } = useSuspenseQuery(
    trpc.conversations.list.queryOptions({
      status: search.status,
      assignee: search.assignee,
      query: search.q,
    }),
  );
  const [query, setQuery] = useState(search.q ?? "");
  const searchBox = useRef<HTMLInputElement>(null);
  // An open conversation keeps the browser find bar for its messages.
  useFindShortcut(() => focusFindField(searchBox.current), !params.number);

  // Typing waits a moment before the URL changes, so each key does not load the list again.
  useEffect(() => {
    const text = query.trim() || undefined;
    if (text === search.q) return;
    const timer = setTimeout(() => {
      void navigate({
        search: (prev) => ({ ...prev, q: text }),
        replace: true,
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [query, search.q, navigate]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-3 px-3 pt-4 pb-2">
        <FilterTabs />
        <label className="relative">
          <Search className="text-fg-subtle pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <input
            {...noAutofill}
            ref={searchBox}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by subject, customer or #number"
            aria-label="Search conversations"
            className={cn(inputClasses, "h-9 pl-9")}
          />
        </label>
      </div>
      <ul className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-4">
        {data.map((item) => (
          <li key={item.id}>
            <ConversationRow
              item={item}
              active={params.number === item.number}
            />
          </li>
        ))}
        {data.length === 0 ? (
          <li className="text-fg-subtle px-3 py-8 text-center text-sm">
            {search.q
              ? "No conversation matches."
              : search.status === "open"
                ? "No open conversations. All answered."
                : "No closed conversations yet."}
          </li>
        ) : null}
      </ul>
    </div>
  );
}
