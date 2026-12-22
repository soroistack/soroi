import type { TRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { EmailSearch } from "~/features/emails/email-search";
import type { AppRouter } from "~/platform/root-router";

// The route loader and the page must ask with the same input.
export function emailListOptions(
  trpc: TRPCOptionsProxy<AppRouter>,
  search: EmailSearch,
) {
  return trpc.emails.list.infiniteQueryOptions(
    { status: search.status, query: search.q },
    { getNextPageParam: (page) => (page.more ? page.emails.at(-1)?.id : null) },
  );
}
