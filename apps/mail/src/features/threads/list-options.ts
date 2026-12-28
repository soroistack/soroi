import type { TRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { MailSearch } from "~/features/threads/mail-search";
import type { AppRouter } from "~/platform/root-router";

type Trpc = TRPCOptionsProxy<AppRouter>;

const folderOptions = (
  trpc: Trpc,
  box: number,
  { folder, label }: MailSearch,
) =>
  trpc.threads.list.infiniteQueryOptions(
    { box, folder: folder ?? "inbox", labelId: label },
    { getNextPageParam: (page) => page.next },
  );

const searchOptions = (trpc: Trpc, box: number, query: string) =>
  trpc.threads.search.infiniteQueryOptions(
    { box, query },
    { getNextPageParam: (page) => page.next },
  );

/** The list that the address of the page asks for. A search answers in the same shape as a folder. */
export const listOptions = (trpc: Trpc, box: number, search: MailSearch) =>
  search.q
    ? (searchOptions(trpc, box, search.q) as never as ReturnType<
        typeof folderOptions
      >)
    : folderOptions(trpc, box, search);
