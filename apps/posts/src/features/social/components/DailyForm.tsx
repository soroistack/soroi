import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

export function DailyForm() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(trpc.social.worker.queryOptions());
  const [time, setTime] = useState(data.dailyAt ?? "");
  const save = useMutation(
    trpc.social.saveDailyAt.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries();
        toast.success("Saved.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="font-medium">Look for threads every day</h2>
        <p className="text-fg-muted text-sm">
          The Posts app on your computer starts at this time, on the computer's
          clock. When the computer is off, it starts later that day. Leave it
          empty to look only when you ask.
        </p>
      </div>
      <form
        className="rounded-panel bg-surface flex items-center gap-3 p-6"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate({ dailyAt: time || null });
        }}
      >
        <input
          type="time"
          aria-label="Time of day"
          value={time}
          onChange={(event) => setTime(event.target.value)}
          className={cn(inputClasses, "h-10 w-36 tabular-nums")}
        />
        <Button
          type="submit"
          variant="secondary"
          disabled={save.isPending || time === (data.dailyAt ?? "")}
        >
          Save
        </Button>
      </form>
    </section>
  );
}
