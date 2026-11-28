import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { formatTime } from "~/ui/format-time";

export function SharesList({ projectId }: { projectId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(
    trpc.shares.list.queryOptions({ projectId }),
  );
  const end = useMutation(
    trpc.shares.delete.mutationOptions({
      onSuccess: async () => {
        toast.success("Link ended");
        await queryClient.invalidateQueries(
          trpc.shares.list.queryFilter({ projectId }),
        );
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  if (data.rows.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-base font-medium tracking-tight">
        Open links
      </h2>
      <ul className="rounded-panel border-line flex flex-col border">
        {data.rows.map((row) => (
          <li
            key={row.id}
            className="border-line flex flex-wrap items-center gap-3 border-b px-4 py-2.5 text-sm last:border-b-0"
          >
            <span className="min-w-0 flex-1 truncate font-medium">
              {row.label}
            </span>
            <span className="text-fg-muted text-caption">
              {row.viewsLeft} {row.viewsLeft === 1 ? "view" : "views"} left,
              until {formatTime(row.expiresAt)}, by{" "}
              {row.createdBy ?? "a deleted account"}
            </span>
            <Button
              size="sm"
              variant="ghost"
              loading={end.isPending}
              onClick={() => end.mutate({ projectId, shareId: row.id })}
            >
              End link
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
