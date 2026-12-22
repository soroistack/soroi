import { useState } from "react";
import { Button, cn, inputClasses, ListFilter } from "@soroi/ui";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { HealthNote } from "~/features/limits/components/HealthNote";
import { useIsAdmin } from "~/features/session/use-is-admin";
import { SuppressionRow } from "~/features/suppressions/components/SuppressionRow";
import { useTRPC } from "~/platform/trpc-client";
import { EmptyNote } from "~/ui/EmptyNote";
import { Page } from "~/ui/Page";

export function SuppressionPage() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const isAdmin = useIsAdmin();
  const { data: health } = useSuspenseQuery(trpc.health.get.queryOptions());
  const [query, setQuery] = useState("");
  const [address, setAddress] = useState("");
  const { data: rows = [] } = useQuery({
    ...trpc.suppressions.list.queryOptions({ query }),
    placeholderData: keepPreviousData,
  });
  const add = useMutation(
    trpc.suppressions.add.mutationOptions({
      onSuccess: (added) => {
        setAddress("");
        toast.success(`${added} is blocked.`);
      },
      onError: (error) => toast.error(error.message),
      onSettled: () =>
        queryClient.invalidateQueries(trpc.suppressions.pathFilter()),
    }),
  );

  return (
    <Page
      title="Suppression"
      description="Nobody here gets e-mail. Bounces and spam reports stay for good."
      actions={
        <ListFilter
          value={query}
          onChange={setQuery}
          placeholder="Find an address"
        />
      }
    >
      <HealthNote health={health} />
      {isAdmin ? (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            add.mutate({ address });
          }}
        >
          <input
            type="email"
            required
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="name@example.com"
            aria-label="Address to block"
            className={cn(inputClasses, "h-10 max-w-sm")}
          />
          <Button type="submit" loading={add.isPending}>
            Block address
          </Button>
        </form>
      ) : null}
      {rows.length ? (
        <ul className="flex flex-col gap-1">
          {rows.map((row) => (
            <SuppressionRow key={row.id} row={row} />
          ))}
        </ul>
      ) : (
        <EmptyNote>{query ? "No address matches." : "Nobody."}</EmptyNote>
      )}
    </Page>
  );
}
