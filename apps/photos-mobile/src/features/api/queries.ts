import type {
  AlbumCard,
  AlbumDetail,
  MediaDetail,
  MediaItem,
  PlacedItem,
  PrivateStatus,
} from "~/features/api/types";
import {
  QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { mutate, query, SignedOutError } from "~/features/api/client";
import { setUnlockToken } from "~/features/private/unlock";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, error) => !(error instanceof SignedOutError) && count < 2,
    },
  },
});

export const keys = {
  timeline: ["timeline"] as const,
  albums: ["albums"] as const,
  album: (id: string) => ["album", id] as const,
  places: ["places"] as const,
  search: (q: string) => ["search", q] as const,
  detail: (id: string) => ["detail", id] as const,
  privateStatus: ["private", "status"] as const,
  privateItems: ["private", "items"] as const,
};

export function useTimeline() {
  return useQuery({
    queryKey: keys.timeline,
    queryFn: () => query<MediaItem[]>("media.timeline"),
  });
}

export function useAlbums() {
  return useQuery({
    queryKey: keys.albums,
    queryFn: () => query<AlbumCard[]>("albums.list"),
  });
}

export function useAlbum(id: string) {
  return useQuery({
    queryKey: keys.album(id),
    queryFn: () => query<AlbumDetail>("albums.get", { id }),
  });
}

export function usePlaces() {
  return useQuery({
    queryKey: keys.places,
    queryFn: () => query<PlacedItem[]>("media.places"),
  });
}

export function useSearch(q: string) {
  return useQuery({
    queryKey: keys.search(q),
    queryFn: () => query<MediaItem[]>("media.search", { q }),
    enabled: q.trim().length > 0,
    placeholderData: (previous) => previous,
  });
}

export function useDetail(id: string, enabled = true) {
  return useQuery({
    queryKey: keys.detail(id),
    queryFn: () => query<MediaDetail>("media.get", { id }),
    enabled,
  });
}

export function usePrivateStatus() {
  return useQuery({
    queryKey: keys.privateStatus,
    queryFn: () => query<PrivateStatus>("private.status"),
  });
}

export function usePrivateItems(unlocked: boolean) {
  return useQuery({
    queryKey: keys.privateItems,
    queryFn: () => query<MediaItem[]>("private.items"),
    enabled: unlocked,
    gcTime: 0,
  });
}

/** After a change, every list that might show the item loads again. */
function refreshLists() {
  void queryClient.invalidateQueries({ queryKey: keys.timeline });
  void queryClient.invalidateQueries({ queryKey: keys.albums });
  void queryClient.invalidateQueries({ queryKey: ["album"] });
  void queryClient.invalidateQueries({ queryKey: keys.places });
  void queryClient.invalidateQueries({ queryKey: ["search"] });
  void queryClient.invalidateQueries({ queryKey: ["private"] });
}

export function useMediaActions() {
  const client = useQueryClient();
  const favorite = useMutation({
    mutationFn: (input: { ids: string[]; favorite: boolean }) =>
      mutate("media.setFavorite", input),
    onSuccess: (_, input) => {
      for (const id of input.ids)
        client.setQueryData<MediaDetail>(keys.detail(id), (old) =>
          old ? { ...old, favorite: input.favorite } : old,
        );
      refreshLists();
    },
  });
  const trash = useMutation({
    mutationFn: (ids: string[]) => mutate("media.trashItems", { ids }),
    onSuccess: refreshLists,
  });
  const hide = useMutation({
    mutationFn: (ids: string[]) => mutate("private.moveIn", { ids }),
    onSuccess: refreshLists,
  });
  const unhide = useMutation({
    mutationFn: (ids: string[]) => mutate("private.moveOut", { ids }),
    onSuccess: refreshLists,
  });
  const deletePrivate = useMutation({
    mutationFn: (ids: string[]) => mutate("private.delete", { ids }),
    onSuccess: refreshLists,
  });
  return { favorite, trash, hide, unhide, deletePrivate };
}

export function useUnlock() {
  return useMutation({
    mutationFn: async (input: { password: string; create: boolean }) => {
      const answer = await mutate<{ token: string | null } | null>(
        input.create ? "private.createPassword" : "private.unlock",
        { password: input.password },
      );
      if (!answer?.token)
        throw new Error("Update Soroi Photos on the server to open Private.");
      setUnlockToken(answer.token);
    },
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ["private"] }),
  });
}

