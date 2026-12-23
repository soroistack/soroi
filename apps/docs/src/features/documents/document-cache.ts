import type { QueryClient } from "@tanstack/react-query";
import type { TRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { PageSize } from "~/features/documents/page-setup";
import type { AppRouter } from "~/platform/root-router";

type Trpc = TRPCOptionsProxy<AppRouter>;
type Summary = {
  id: string;
  title: string;
  excerpt: string;
  shared: boolean;
  pageSize: PageSize;
  updatedAt: Date;
};

// The list and ⌘K read titles from the list cache, so edits show there at once.
// A partial row merges into the cached one and moves it to the top.
export function putInList(
  queryClient: QueryClient,
  trpc: Trpc,
  row: Pick<Summary, "id"> & Partial<Summary>,
) {
  queryClient.setQueryData(trpc.documents.list.queryKey(), (old) => {
    if (!old) return old;
    const current = old.documents.find((item) => item.id === row.id);
    const next: Summary = {
      title: "",
      excerpt: "",
      shared: false,
      pageSize: "a4",
      updatedAt: new Date(),
      ...current,
      ...row,
    };
    return {
      ...old,
      documents: [next, ...old.documents.filter((item) => item.id !== row.id)],
    };
  });
}

export function dropFromList(
  queryClient: QueryClient,
  trpc: Trpc,
  documentId: string,
) {
  queryClient.setQueryData(trpc.documents.list.queryKey(), (old) =>
    old
      ? {
          ...old,
          documents: old.documents.filter((item) => item.id !== documentId),
        }
      : old,
  );
}

export function documentTitle(title: string) {
  return title.trim() || "Untitled document";
}
