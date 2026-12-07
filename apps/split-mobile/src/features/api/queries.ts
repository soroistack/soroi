import type {
  ActivityPage,
  EntryInput,
  GroupData,
  GroupSummary,
  InviteResult,
  Member,
  PersonInput,
} from "~/features/api/types";
import {
  focusManager,
  QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
} from "@tanstack/react-query";
import { AppState } from "react-native";
import { isApiError, mutate, query } from "~/features/api/client";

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

// Other members change groups too, so open screens ask for news every few seconds, as on the web.
const POLL_MS = 10_000;

export function useGroups() {
  return useQuery({
    queryKey: ["groups"],
    queryFn: () => query<GroupSummary[]>("groups.list"),
  });
}

export function useGroup(groupId: string) {
  return useQuery({
    queryKey: ["group", groupId],
    queryFn: () => query<GroupData>("entries.group", { groupId }),
    refetchInterval: POLL_MS,
  });
}

export function useMembers() {
  return useQuery({
    queryKey: ["members"],
    queryFn: () => query<Member[]>("groups.members"),
    staleTime: 60_000,
  });
}

export function useActivity(groupId?: string, enabled = true) {
  return useInfiniteQuery({
    enabled,
    queryKey: ["activity", groupId ?? "all"],
    queryFn: ({ pageParam }) =>
      query<ActivityPage>("activity.list", { groupId, cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    refetchInterval: POLL_MS,
  });
}

/** A write. Afterwards every list refreshes, because balances and the log change with it. */
function useWrite<Input, Output = unknown>(path: string) {
  return useMutation({
    mutationFn: (input: Input) => mutate<Output>(path, input),
    onSettled: () => queryClient.invalidateQueries(),
  });
}

export const useSaveEntry = () =>
  useWrite<EntryInput, { id: string }>("entries.save");
export const useDeleteEntry = () =>
  useWrite<{ entryId: string; baseRevision?: number }>("entries.delete");
export const useRestoreEntry = () =>
  useWrite<{ entryId: string }>("entries.restore");
export const useCreateGroup = () =>
  useWrite<
    { name: string; currency: string; people: PersonInput[] },
    { id: string }
  >("groups.create");
export const useAddPerson = () =>
  useWrite<{ groupId: string } & PersonInput, { id: string }>(
    "groups.addPerson",
  );
export const useRemovePerson = () =>
  useWrite<{ personId: string }>("groups.removePerson");
export const useUpdateGroup = () =>
  useWrite<{ groupId: string; name?: string; currency?: string }>(
    "groups.update",
  );
export const useDeleteGroup = () =>
  useWrite<{ groupId: string }>("groups.delete");
export const useUpdatePerson = () =>
  useWrite<{ personId: string; name?: string; userId?: string | null }>(
    "groups.updatePerson",
  );
export const useInvitePerson = () =>
  useWrite<
    { groupId: string; email: string; name?: string },
    { id: string; invite: InviteResult }
  >("groups.invitePerson");
export const useResendInvite = () =>
  useWrite<{ personId: string }>("groups.resendInvite");
