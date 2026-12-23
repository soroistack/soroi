import type {
  Agenda,
  CalendarList,
  EventFields,
  Occurrence,
  PlanInput,
} from "~/features/api/types";
import type { DayKey } from "~/features/views/days";
import { useState } from "react";
import {
  focusManager,
  QueryClient,
  useMutation,
  useQuery,
} from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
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

// Other people change shared calendars, so the open month asks for news now and then.
const POLL_MS = 30_000;

/** The phone's time zone. Timed events show and repeat in it, as the web uses the browser's. */
export function phoneTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

type Range = { start: DayKey; end: DayKey; timeZone: string };

const agendaKey = (range: Range) => [
  "agenda",
  range.start,
  range.end,
  range.timeZone,
];

export function agendaOptions(range: Range) {
  return {
    queryKey: agendaKey(range),
    queryFn: () => query<Agenda>("events.agenda", range),
  };
}

export function useAgenda(range: Range) {
  return useQuery({
    ...agendaOptions(range),
    refetchInterval: POLL_MS,
    placeholderData: (previous: Agenda | undefined) => previous,
  });
}

export function useCalendars() {
  return useQuery({
    queryKey: ["calendars"],
    queryFn: () => query<CalendarList>("calendars.list"),
    refetchInterval: POLL_MS,
  });
}

/** An occurrence from any month already on the phone. The event screen opens from these. */
export function cachedOccurrence(id: string): Occurrence | null {
  for (const [, data] of queryClient.getQueriesData<Agenda>({
    queryKey: ["agenda"],
  })) {
    const found = data?.occurrences.find((occurrence) => occurrence.id === id);
    if (found) return found;
  }
  return null;
}

/** A write. Afterwards every list refreshes, because an event can show in several months. */
function useWrite<Input, Output = unknown>(path: string) {
  return useMutation({
    mutationFn: (input: Input) => mutate<Output>(path, input),
    onSettled: () => queryClient.invalidateQueries(),
  });
}

/** A new event keeps one id while its form is open, so saving again after a lost answer makes no second one. */
export function useCreateEvent() {
  const [id] = useState(() => randomUUID());
  const create = useWrite<EventFields & { id: string }>("events.create");
  return {
    mutate: (
      fields: EventFields,
      options: Parameters<typeof create.mutate>[1],
    ) => create.mutate({ ...fields, id }, options),
    isPending: create.isPending,
  };
}
export const useUpdateEvent = () =>
  useWrite<EventFields & { eventId: string }>("events.update");
export const useDeleteEvent = () =>
  useWrite<{ eventId: string }>("events.remove");
export const useSetPlan = () => useWrite<PlanInput>("tasks.setPlan");

/** A switch on the calendar list. It flips at once and flips back when the server says no. */
function useListSwitch<Input>(
  path: string,
  patch: (list: CalendarList, input: Input) => CalendarList,
) {
  return useMutation({
    mutationFn: (input: Input) => mutate(path, input),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: ["calendars"] });
      const before = queryClient.getQueryData<CalendarList>(["calendars"]);
      if (before) queryClient.setQueryData(["calendars"], patch(before, input));
      return { before };
    },
    onError: (_error, _input, context) => {
      if (context?.before)
        queryClient.setQueryData(["calendars"], context.before);
    },
    onSettled: () => queryClient.invalidateQueries(),
  });
}

export const useSetListed = () =>
  useListSwitch<{ calendarId: string; listed: boolean; active?: boolean }>(
    "calendars.setListed",
    (list, input) => ({
      ...list,
      calendars: list.calendars.map((calendar) =>
        calendar.id === input.calendarId
          ? {
              ...calendar,
              listed: input.listed,
              active: input.active ?? calendar.active,
            }
          : calendar,
      ),
    }),
  );
export const useSetNotesActive = () =>
  useListSwitch<{ active: boolean }>(
    "calendars.setNotesActive",
    (list, input) => ({ ...list, notesActive: input.active }),
  );
export const useSetHolidays = () =>
  useListSwitch<{ active: boolean }>(
    "calendars.setHolidays",
    (list, input) => ({
      ...list,
      holidays: { ...list.holidays, active: input.active },
    }),
  );
