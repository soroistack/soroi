import type { QueryClient } from "@tanstack/react-query";
import type { TRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { AppRouter } from "~/platform/root-router";

type Trpc = TRPCOptionsProxy<AppRouter>;
type Summary = {
  id: string;
  title: string;
  slides: number;
  shared: boolean;
  updatedAt: Date;
};

// The list and ⌘K read titles from the list cache, so edits show there at once.
// A partial row merges into the cached one and moves it to the top.
export function putInList(
  queryClient: QueryClient,
  trpc: Trpc,
  row: Pick<Summary, "id"> & Partial<Summary>,
) {
  queryClient.setQueryData(trpc.decks.list.queryKey(), (old) => {
    if (!old) return old;
    const current = old.decks.find((item) => item.id === row.id);
    const next: Summary = {
      title: "",
      slides: 1,
      shared: false,
      updatedAt: new Date(),
      ...current,
      ...row,
    };
    return {
      ...old,
      decks: [next, ...old.decks.filter((item) => item.id !== row.id)],
    };
  });
}

export function dropFromList(
  queryClient: QueryClient,
  trpc: Trpc,
  deckId: string,
) {
  queryClient.setQueryData(trpc.decks.list.queryKey(), (old) =>
    old
      ? { ...old, decks: old.decks.filter((item) => item.id !== deckId) }
      : old,
  );
}
