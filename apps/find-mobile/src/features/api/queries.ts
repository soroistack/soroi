import type { Contact, Person, Shares } from "~/features/api/types";
import {
  focusManager,
  QueryClient,
  useMutation,
  useQuery,
} from "@tanstack/react-query";
import { AppState } from "react-native";
import { call, isApiError } from "~/features/api/client";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5_000,
      retry: (count, error) => !isApiError(error, "unauthorized") && count < 2,
    },
  },
});

// React Native has no window focus. Coming back to the app counts as focus, so data refreshes.
AppState.addEventListener("change", (state) =>
  focusManager.setFocused(state === "active"),
);

// While the map is open, the server learns that someone looks and asks stale phones for a fix.
// The answer comes within a few seconds, so the first polls are quick and later ones slow.
const LOOK_MS = 15_000;

export function usePeople() {
  return useQuery({
    queryKey: ["people"],
    queryFn: () => call<{ people: Person[] }>("POST", "look"),
    select: (data) => data.people,
    refetchInterval: (query) =>
      query.state.data?.people.some((p) => p.asking) ? 5_000 : LOOK_MS,
    refetchIntervalInBackground: false,
  });
}

export function useShares() {
  return useQuery({
    queryKey: ["shares"],
    queryFn: () => call<Shares>("GET", "shares"),
  });
}

function refresh(shares?: Shares) {
  if (shares) queryClient.setQueryData(["shares"], shares);
  else void queryClient.invalidateQueries({ queryKey: ["shares"] });
  void queryClient.invalidateQueries({ queryKey: ["people"] });
}

export function useStopSharing() {
  return useMutation({
    mutationFn: (userId: string) =>
      call<Shares>("POST", "shares/stop", { userId }),
    onSuccess: refresh,
  });
}

export function useHide() {
  return useMutation({
    mutationFn: (userId: string) =>
      call<Shares>("POST", "shares/hide", { userId }),
    onSuccess: refresh,
  });
}

export function useCreateInvite() {
  return useMutation({
    mutationFn: () =>
      call<{ url: string; code: string; expiresAt: number }>("POST", "invites"),
  });
}

export function useAcceptInvite() {
  return useMutation({
    mutationFn: (input: { code: string; shareBack: boolean }) =>
      call<{ ok: true; owner: Contact }>("POST", "invites/accept", input),
    onSuccess: () => refresh(),
  });
}
