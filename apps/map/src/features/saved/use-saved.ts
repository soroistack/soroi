import type { Saved, SavedKind } from "~/features/saved/saved";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  forgetPlaceFn,
  savePlaceFn,
  savedPlacesFn,
} from "~/features/saved/functions";

export const savedQuery = () =>
  queryOptions({
    queryKey: ["saved"],
    queryFn: () => savedPlacesFn(),
    staleTime: Infinity,
  });

/** Home and work of the signed-in person, and setters. `places` is null when signed out. */
export function useSaved() {
  const queryClient = useQueryClient();
  const saved = useQuery(savedQuery());
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["saved"] });
  const save = useMutation({
    mutationFn: (place: Saved) => savePlaceFn({ data: place }),
    onSuccess: refresh,
  });
  const forget = useMutation({
    mutationFn: (kind: SavedKind) => forgetPlaceFn({ data: kind }),
    onSuccess: refresh,
  });
  const places = saved.data ?? null;
  return {
    places,
    loading: saved.isPending,
    of: (kind: SavedKind) => places?.find((p) => p.kind === kind) ?? null,
    save: save.mutate,
    forget: forget.mutate,
  };
}
