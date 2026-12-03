import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

// The person's calendars, with show/hide and add/remove that update the list before the server answers.
export function useCalendarList() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const listKey = trpc.calendars.list.queryKey();
  const { data } = useSuspenseQuery(trpc.calendars.list.queryOptions());

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: listKey });
    void queryClient.invalidateQueries({
      queryKey: trpc.events.agenda.pathKey(),
    });
  };

  const setListed = useMutation(
    trpc.calendars.setListed.mutationOptions({
      onMutate: (input) => {
        queryClient.setQueryData(
          listKey,
          (old) =>
            old && {
              ...old,
              calendars: old.calendars.map((row) =>
                row.id === input.calendarId
                  ? {
                      ...row,
                      listed: input.listed || row.role === "owner",
                      active: input.active ?? true,
                    }
                  : row,
              ),
            },
        );
      },
      onError: (error) => {
        toast.error(error.message);
        refresh();
      },
      // Adding or removing a calendar changes which events the agenda holds.
      onSuccess: (_, input) => {
        if (input.active === undefined) refresh();
      },
    }),
  );

  const setNotesActive = useMutation(
    trpc.calendars.setNotesActive.mutationOptions({
      onMutate: ({ active }) => {
        queryClient.setQueryData(
          listKey,
          (old) => old && { ...old, notesActive: active },
        );
      },
      onError: (error) => {
        toast.error(error.message);
        refresh();
      },
    }),
  );

  return {
    calendars: data.calendars,
    notesActive: data.notesActive,
    listed: data.calendars.filter((row) => row.listed),
    toggle: (calendarId: string, active: boolean) =>
      setListed.mutate({ calendarId, listed: true, active }),
    add: (calendarId: string) => setListed.mutate({ calendarId, listed: true }),
    remove: (calendarId: string) =>
      setListed.mutate({ calendarId, listed: false }),
    setNotesActive: (active: boolean) => setNotesActive.mutate({ active }),
    refresh,
  };
}
