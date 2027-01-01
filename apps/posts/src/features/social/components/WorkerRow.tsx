import { Button } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { formatRelative } from "~/ui/format-relative";

const POLL_MS = 15_000;

export function WorkerRow({ running }: { running: boolean }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery({
    ...trpc.social.worker.queryOptions(),
    refetchInterval: POLL_MS,
  });
  const look = useMutation(
    trpc.social.look.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries();
        toast.success("Your computer starts in a moment.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p suppressHydrationWarning className="text-fg-muted text-sm">
        {data.seenAt === null
          ? "The Posts app on your computer does the work. Install it and connect it to this workspace."
          : data.online
            ? `${data.computer} is ready.`
            : `${data.computer} was last on ${formatRelative(data.seenAt, new Date())}. Turn it on to look and post.`}{" "}
        {data.dailyAt
          ? `It looks every day at ${data.dailyAt}.`
          : "It looks only when you ask."}
      </p>
      {data.online ? (
        <Button
          size="sm"
          disabled={running || look.isPending}
          onClick={() => look.mutate()}
        >
          Look now
        </Button>
      ) : null}
    </div>
  );
}
