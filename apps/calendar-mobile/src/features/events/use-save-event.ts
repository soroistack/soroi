import type {
  EventChanges,
  EventFields,
  VisibleCalendar,
} from "~/features/api/types";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { router } from "expo-router";
import { Alert } from "react-native";
import { useCreateEvent, useUpdateEvent } from "~/features/api/queries";

/** Makes a new event, or changes the whole series of one, and closes the sheet. */
export function useSaveEvent() {
  const create = useCreateEvent();
  const update = useUpdateEvent();
  const options = {
    onSuccess: () => {
      void notificationAsync(NotificationFeedbackType.Success);
      router.back();
    },
    onError: (error: Error) => Alert.alert("Could not save", error.message),
  };

  return {
    add: (fields: EventFields) => create.mutate(fields, options),
    change: (eventId: string, fields: EventChanges) =>
      update.mutate({ ...fields, eventId }, options),
    busy: create.isPending || update.isPending,
  };
}

/** The first own calendar that is shown, so a new event lands where the person looks. */
export function defaultCalendarId(calendars: VisibleCalendar[]) {
  const own = calendars.filter(
    (calendar) => calendar.role === "owner" && !calendar.feed,
  );
  return (
    own.find((calendar) => calendar.active)?.id ??
    own[0]?.id ??
    calendars[0]?.id ??
    ""
  );
}
