import { Button, PageHeader } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { Lock } from "lucide-react";
import { MediaBrowser } from "~/features/media/components/MediaBrowser";
import { countLabel } from "~/features/media/count-label";
import { PrivateActions } from "~/features/private/components/PrivateActions";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/private");

export function PrivateCollection() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { today } = route.useLoaderData();
  const { data: items } = useSuspenseQuery(trpc.private.items.queryOptions());
  const lock = useMutation(
    trpc.private.lock.mutationOptions({
      onSuccess: async () => {
        queryClient.removeQueries({ queryKey: trpc.private.items.queryKey() });
        await queryClient.invalidateQueries(trpc.private.status.queryFilter());
      },
    }),
  );
  return (
    <MediaBrowser
      items={items}
      layout="days"
      today={today}
      header={
        <PageHeader
          title="Private"
          description={
            items.length
              ? countLabel(items)
              : "Hidden from the rest of Soroi Photos."
          }
          actions={
            <Button
              variant="secondary"
              size="sm"
              disabled={lock.isPending}
              onClick={() => lock.mutate()}
            >
              <Lock />
              Lock
            </Button>
          }
        />
      }
      empty={
        <p className="text-fg-muted py-16 text-center">
          Nothing here yet. Select photos on the Photos page and pick Move to
          Private.
        </p>
      }
      selectionActions={(selection) => <PrivateActions selection={selection} />}
    />
  );
}
