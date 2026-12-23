import type { TRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { MailSearch } from "~/features/threads/mail-search";
import type { AppRouter } from "~/platform/root-router";

type Trpc = TRPCOptionsProxy<AppRouter>;

export const folderOptions = (trpc: Trpc, { folder, label }: MailSearch) =>
  trpc.threads.list.infiniteQueryOptions(
    { folder: folder ?? "inbox", labelId: label },
    { getNextPageParam: (page) => page.next },
  );

export const searchOptions = (trpc: Trpc, query: string) =>
  trpc.threads.search.infiniteQueryOptions(
    { query },
    { getNextPageParam: (page) => page.next },
  );
