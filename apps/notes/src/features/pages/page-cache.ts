import type { QueryClient } from "@tanstack/react-query";
import type { TRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { PagePlan } from "~/features/pages/plan";
import type { AppRouter } from "~/platform/root-router";

type Trpc = TRPCOptionsProxy<AppRouter>;
type Summary = {
  id: string;
  title: string;
  excerpt: string;
  shared: boolean;
  plan: PagePlan | null;
  createdAt: Date;
  updatedAt: Date;
};

// The sidebar, ⌘K and page links read titles from the list cache, so edits show there at once.
// A partial row merges into the cached one and moves it to the top.
export function putInList(
  queryClient: QueryClient,
  trpc: Trpc,
  row: Pick<Summary, "id"> & Partial<Summary>,
) {
  queryClient.setQueryData(trpc.pages.list.queryKey(), (old) => {
    if (!old) return old;
    const current = old.pages.find((item) => item.id === row.id);
    const next: Summary = {
      title: "",
      excerpt: "",
      shared: false,
      plan: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...current,
      ...row,
    };
    return {
      ...old,
      pages: [next, ...old.pages.filter((item) => item.id !== row.id)],
    };
  });
}

// The "Shared with you" list of a guest. It shows only pages it has already.
export function putInSharedList(
  queryClient: QueryClient,
  trpc: Trpc,
  row: Pick<Summary, "id" | "title" | "excerpt" | "updatedAt">,
) {
  queryClient.setQueryData(trpc.access.withMe.queryKey(), (old) => {
    const current = old?.find((item) => item.id === row.id);
    if (!old || !current) return old;
    return [
      { ...current, ...row },
      ...old.filter((item) => item.id !== row.id),
    ];
  });
}

export function dropFromList(
  queryClient: QueryClient,
  trpc: Trpc,
  pageId: string,
) {
  queryClient.setQueryData(trpc.pages.list.queryKey(), (old) =>
    old
      ? { ...old, pages: old.pages.filter((item) => item.id !== pageId) }
      : old,
  );
}

export function pageTitle(title: string) {
  return title.trim() || "Untitled";
}
