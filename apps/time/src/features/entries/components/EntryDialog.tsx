import type { EntryRow } from "~/features/entries/server/service";
import { useState } from "react";
import { Button, cn, ConfirmButton, inputClasses, Modal } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { Lock, MessageCircleQuestion, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { localDate, localTime } from "~/features/clock/zone";
import { EntryHistory } from "~/features/entries/components/EntryHistory";
import { useRefresh } from "~/features/entries/components/use-refresh";
import { useMembers } from "~/features/members/components/use-members";
import { ProjectSelect } from "~/features/projects/components/ProjectSelect";
import { AskForm } from "~/features/questions/components/AskForm";
import { useSession } from "~/features/session/components/use-session";
import { useTRPC } from "~/platform/trpc-client";

// Edit, delete or ask about one entry. Locked entries only show what they hold.
export function EntryDialog({
  entry,
  timeZone,
  onClose,
}: {
  entry: EntryRow;
  timeZone: string;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const refresh = useRefresh();
  const session = useSession();
  const { nameOf } = useMembers();
  const [asking, setAsking] = useState(false);
  const [description, setDescription] = useState(entry.description);
  const [projectId, setProjectId] = useState(entry.projectId);
  const [date, setDate] = useState(localDate(entry.startedAt, timeZone));
  const [start, setStart] = useState(localTime(entry.startedAt, timeZone));
  const [end, setEnd] = useState(
    entry.endedAt ? localTime(entry.endedAt, timeZone) : null,
  );
  const onError = (error: { message: string }) => toast.error(error.message);
  const update = useMutation(
    trpc.entries.update.mutationOptions({
      onSuccess: async () => {
        await refresh();
        onClose();
      },
      onError,
    }),
  );
  const remove = useMutation(
    trpc.entries.delete.mutationOptions({
      onSuccess: async () => {
        toast.success("Entry deleted.");
        await refresh();
        onClose();
      },
      onError,
    }),
  );
  const someoneElse = entry.userId !== session.user.id;
  const timesChanged =
    date !== localDate(entry.startedAt, timeZone) ||
    start !== localTime(entry.startedAt, timeZone) ||
    end !== (entry.endedAt ? localTime(entry.endedAt, timeZone) : null);

  return (
    <Modal
      title={someoneElse ? `${nameOf(entry.userId)}'s entry` : "Entry"}
      onClose={onClose}
      wide
    >
      {asking ? (
        <AskForm
          target={{ entryId: entry.id }}
          placeholder={`What would you like ${nameOf(entry.userId)} to check?`}
          onCancel={() => setAsking(false)}
        />
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            update.mutate({
              entryId: entry.id,
              description,
              projectId,
              times: timesChanged ? { date, start, end } : undefined,
            });
          }}
        >
          {entry.locked ? (
            <p className="bg-raised/70 rounded-control text-fg-muted flex items-center gap-2 px-3 py-2 text-sm">
              <Lock className="size-4 shrink-0" />
              {session.isAdmin
                ? "This entry is in an invoiced period. Unlock the period on the Export page to change it."
                : "This entry is in an invoiced period. Ask an admin if it needs a change."}
            </p>
          ) : null}
          <fieldset disabled={entry.locked} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Description</span>
              <input
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={500}
                placeholder="No description"
                className={cn(inputClasses, "h-10")}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Project</span>
              <ProjectSelect value={projectId} onChange={setProjectId} />
            </label>
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">Day</span>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                  className={cn(inputClasses, "h-10 w-40")}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">Start</span>
                <input
                  type="time"
                  required
                  value={start}
                  onChange={(event) => setStart(event.target.value)}
                  className={cn(inputClasses, "h-10 w-28 max-sm:px-1.5")}
                />
              </label>
              {end !== null ? (
                <label className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium">End</span>
                  <input
                    type="time"
                    required
                    value={end}
                    onChange={(event) => setEnd(event.target.value)}
                    className={cn(inputClasses, "h-10 w-28 max-sm:px-1.5")}
                  />
                </label>
              ) : (
                <span className="text-accent pb-2.5 text-sm">
                  Still running
                </span>
              )}
            </div>
          </fieldset>
          <div className="flex flex-wrap items-center gap-2">
            {!entry.locked ? (
              <ConfirmButton
                type="button"
                variant="ghost"
                onConfirm={() => remove.mutate({ entryId: entry.id })}
                confirmLabel="Delete for good"
                disabled={remove.isPending}
              >
                <Trash2 /> Delete
              </ConfirmButton>
            ) : null}
            {session.isAdmin && someoneElse ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => setAsking(true)}
              >
                <MessageCircleQuestion /> Ask {nameOf(entry.userId)}
              </Button>
            ) : null}
            <div className="ml-auto flex gap-2">
              <Button type="button" variant="ghost" onClick={onClose}>
                Close
              </Button>
              {!entry.locked ? (
                <Button
                  type="submit"
                  variant="primary"
                  disabled={update.isPending}
                >
                  Save
                </Button>
              ) : null}
            </div>
          </div>
        </form>
      )}
      <EntryHistory entryId={entry.id} timeZone={timeZone} />
    </Modal>
  );
}
