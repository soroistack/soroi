import type {
  ActivityPage,
  DetailsData,
  EntryInput,
  GroupData,
  GroupSummary,
  InviteResult,
  Member,
  MethodInput,
  MineData,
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

/** The receipt photo as a data URI. A photo never changes: a new one gets a new id. */
export function useReceiptPhoto(receiptId: string | null) {
  return useQuery({
    enabled: receiptId !== null,
    queryKey: ["receipt", receiptId],
    queryFn: () => query<string>("entries.receipt", { receiptId }),
    staleTime: Infinity,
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

export function usePaymentsMine() {
  return useQuery({
    queryKey: ["payments"],
    queryFn: () => query<MineData>("payments.mine"),
  });
}

export function usePayDetails(groupId: string, personId: string) {
  return useQuery({
    queryKey: ["pay-details", groupId, personId],
    queryFn: () =>
      query<DetailsData>("payments.details", { groupId, personId }),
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
export const useMakeInviteLink = () =>
  useWrite<{ personId: string }, { url: string }>("invites.makeLink");
export const useConfirmPayment = () =>
  useWrite<{ entryId: string }>("entries.confirm");
export const useSaveMethod = () => useWrite<MethodInput>("payments.save");
export const useRemoveMethod = () =>
  useWrite<{ id: string }>("payments.remove");
export const useSetDefaultMethod = () =>
  useWrite<{ id: string }>("payments.setDefault");
export const useSetGroupMethod = () =>
  useWrite<{ groupId: string; methodId: string | null }>(
    "payments.setGroupMethod",
  );
export const useRequestDetails = () =>
  useWrite<{ groupId: string; personId: string }, { sent: boolean }>(
    "payments.request",
  );
