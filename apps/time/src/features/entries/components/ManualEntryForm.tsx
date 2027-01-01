import { useState } from "react";
import { Button, cn, inputClasses, useRetryId } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { localDate, localTime } from "~/features/clock/zone";
import { useRefresh } from "~/features/entries/components/use-refresh";
import { ProjectSelect } from "~/features/projects/components/ProjectSelect";
import { useSession } from "~/features/session/components/use-session";
import { useTRPC } from "~/platform/trpc-client";

function roundedTime(ms: number, timeZone: string) {
  const step = 5 * 60_000;
  return localTime(new Date(Math.round(ms / step) * step), timeZone);
}

// Adds a finished entry. An end before the start counts as the next day.
export function ManualEntryForm({ userId }: { userId?: string }) {
  const trpc = useTRPC();
  const refresh = useRefresh();
  const { timeZone } = useSession();
  const retry = useRetryId();
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState<string | null>(null);
  const [date, setDate] = useState(() => localDate(new Date(), timeZone));
  const [start, setStart] = useState(() =>
    roundedTime(Date.now() - 3600_000, timeZone),
  );
  const [end, setEnd] = useState(() => roundedTime(Date.now(), timeZone));
  const create = useMutation(
    trpc.entries.create.mutationOptions({
      onSuccess: () => {
        setDescription("");
        retry.saved();
        toast.success("Entry added.");
        return refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <form
      className="grid gap-3 sm:grid-cols-[1fr_14rem]"
      onSubmit={(event) => {
        event.preventDefault();
        const input = { userId, description, projectId, date, start, end };
        create.mutate({ id: retry.idFor(input), ...input });
      }}
    >
      <input
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        placeholder="What did you work on?"
        aria-label="Description"
        maxLength={500}
        className={cn(inputClasses, "h-11 text-base")}
      />
      <ProjectSelect
        value={projectId}
        onChange={setProjectId}
        aria-label="Project"
        className="h-11"
      />
      <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
        <input
          type="date"
          value={date}
          required
          onChange={(event) => setDate(event.target.value)}
          aria-label="Day"
          className={cn(inputClasses, "h-10 w-40")}
        />
        <input
          type="time"
          value={start}
          required
          onChange={(event) => setStart(event.target.value)}
          aria-label="Start"
          className={cn(inputClasses, "h-10 w-28 max-sm:px-1.5")}
        />
        <span className="text-fg-subtle text-sm">to</span>
        <input
          type="time"
          value={end}
          required
          onChange={(event) => setEnd(event.target.value)}
          aria-label="End"
          className={cn(inputClasses, "h-10 w-28 max-sm:px-1.5")}
        />
        <Button
          type="submit"
          variant="primary"
          disabled={create.isPending}
          className="ml-auto h-10"
        >
          <Plus /> Add entry
        </Button>
      </div>
    </form>
  );
}
