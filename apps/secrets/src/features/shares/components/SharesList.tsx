import { Button } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { formatTime } from "~/ui/format-time";

export function SharesList({
  vaultId,
  names,
}: {
  vaultId: string;
  names: Map<string, string>;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(
    trpc.shares.list.queryOptions({ vaultId }),
  );
  const end = useMutation(
    trpc.shares.delete.mutationOptions({
      onSuccess: async () => {
        toast.success("Link ended");
        await queryClient.invalidateQueries(
          trpc.shares.list.queryFilter({ vaultId }),
        );
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  if (data.rows.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-base font-medium tracking-tight">
        Open share links
      </h2>
      <ul className="bg-surface rounded-panel flex flex-col px-4 py-1">
        {data.rows.map((row) => (
          <li
            key={row.id}
            className="flex flex-wrap items-center gap-3 py-2.5 text-sm"
          >
            <span className="min-w-full flex-1 truncate font-medium sm:min-w-0">
              {names.get(row.itemId) ?? "A deleted item"}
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
              onClick={() => end.mutate({ shareId: row.id })}
            >
              End link
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
