import { ConfirmButton, PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { MediaBrowser } from "~/features/media/components/MediaBrowser";
import { TrashActions } from "~/features/media/components/TrashActions";
import { TRASH_DAYS } from "~/features/media/trash";
import { useMediaActions } from "~/features/media/use-media-actions";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/trash");

export function TrashPage() {
  const trpc = useTRPC();
  const actions = useMediaActions();
  const { today } = route.useLoaderData();
  const { data: items } = useSuspenseQuery(trpc.media.trash.queryOptions());
  return (
    <MediaBrowser
      items={items}
      layout="flat"
      today={today}
      header={
        <PageHeader
          title="Trash"
          description={`Photos here are out of your library and albums. Each one is deleted for good ${TRASH_DAYS} days after it was trashed.`}
          actions={
            items.length ? (
              <ConfirmButton
                variant="secondary"
                size="sm"
                disabled={actions.busy}
                confirmLabel={`Delete all ${items.length} for good?`}
                onConfirm={() => void actions.deleteForever()}
              >
                <Trash2 />
                Empty trash
              </ConfirmButton>
            ) : null
          }
        />
      }
      empty={
        <p className="text-fg-muted py-20 text-center">The trash is empty.</p>
      }
      selectionActions={(selection) => <TrashActions selection={selection} />}
    />
  );
}
