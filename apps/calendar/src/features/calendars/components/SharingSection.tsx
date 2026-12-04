import type { AccessLevel } from "~/features/calendars/access";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AccessSelect } from "~/features/calendars/components/AccessSelect";
import { useTRPC } from "~/platform/trpc-client";

// Who sees the calendar. Every change saves at once; a person gets the stronger of both levels.
export function SharingSection({
  calendarId,
  workspaceName,
}: {
  calendarId: string;
  workspaceName: string;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const key = trpc.calendars.sharing.queryKey({ calendarId });
  const sharing = useQuery(trpc.calendars.sharing.queryOptions({ calendarId }));

  const settled = {
    onError: (error: { message: string }) => toast.error(error.message),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: key });
      void queryClient.invalidateQueries({
        queryKey: trpc.calendars.list.queryKey(),
      });
    },
  };
  const setWorkspace = useMutation(
    trpc.calendars.update.mutationOptions({
      ...settled,
      onMutate: ({ workspaceAccess }) =>
        queryClient.setQueryData(
          key,
          (old) => old && { ...old, workspaceAccess: workspaceAccess! },
        ),
    }),
  );
  const setPerson = useMutation(
    trpc.calendars.setShare.mutationOptions({
      ...settled,
      onMutate: ({ userId, level }) =>
        queryClient.setQueryData(
          key,
          (old) =>
            old && {
              ...old,
              people: old.people.map((row) =>
                row.userId === userId ? { ...row, level } : row,
              ),
            },
        ),
    }),
  );

  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-medium">Who sees it</h3>
      {sharing.isPending ? (
        <p className="text-fg-subtle text-sm">Loading…</p>
      ) : sharing.isError ? (
        <p className="text-danger text-sm">{sharing.error.message}</p>
      ) : (
        <ul className="border-line divide-line rounded-control flex flex-col divide-y border">
          <li className="flex items-center gap-3 px-3 py-2">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-medium">
                Everyone in {workspaceName}
              </span>
              <span className="text-fg-subtle text-2xs">
                Also people who join later
              </span>
            </span>
            <AccessSelect
              label={`Access for everyone in ${workspaceName}`}
              value={sharing.data.workspaceAccess}
              onChange={(level: AccessLevel) =>
                setWorkspace.mutate({ calendarId, workspaceAccess: level })
              }
            />
          </li>
          {sharing.data.people.map((person) => (
            <li
              key={person.userId}
              className="flex items-center gap-3 px-3 py-2"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm">{person.name}</span>
                <span className="text-fg-subtle text-2xs truncate">
                  {person.email}
                </span>
              </span>
              <AccessSelect
                label={`Access for ${person.name}`}
                value={person.level}
                onChange={(level) =>
                  setPerson.mutate({ calendarId, userId: person.userId, level })
                }
              />
            </li>
          ))}
        </ul>
      )}
      {sharing.data && sharing.data.people.length === 0 ? (
        <p className="text-fg-subtle text-caption">
          Nobody else is in this workspace yet. Invite people in Soroi Account.
        </p>
      ) : null}
    </section>
  );
}
