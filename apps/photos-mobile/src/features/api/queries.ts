import type { MediaDetail, MediaItem } from "~/features/api/types";
import { QueryClient, useMutation, useQuery } from "@tanstack/react-query";
import { onAccountChange } from "~/features/account/session";
import { mutate, query, SignedOutError } from "~/features/api/client";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, error) => !(error instanceof SignedOutError) && count < 2,
    },
  },
});

onAccountChange(() => queryClient.clear());

const TIMELINE = ["timeline"] as const;

function detailKey(id: string) {
  return ["detail", id] as const;
}

export function useTimeline() {
  return useQuery({
    queryKey: TIMELINE,
    queryFn: () => query<MediaItem[]>("media.timeline"),
  });
}

/** The backup added photos, or a photo changed. */
export function refreshTimeline() {
  void queryClient.invalidateQueries({ queryKey: TIMELINE });
}

export function useDetail(id: string, enabled: boolean) {
  return useQuery({
    queryKey: detailKey(id),
    queryFn: () => query<MediaDetail>("media.get", { id }),
    enabled,
  });
}

export function useFavorite() {
  return useMutation({
    mutationFn: (input: { ids: string[]; favorite: boolean }) =>
      mutate("media.setFavorite", input),
    onSuccess: refreshTimeline,
  });
}

export function useTrash() {
  return useMutation({
    mutationFn: (ids: string[]) => mutate("media.trashItems", { ids }),
    onSuccess: refreshTimeline,
  });
}
