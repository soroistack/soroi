import { Button } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { CampaignRow } from "~/features/campaigns/components/CampaignRow";
import { useTRPC } from "~/platform/trpc-client";
import { EmptyNote } from "~/ui/EmptyNote";
import { Page } from "~/ui/Page";

export function CampaignsPage() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: campaigns } = useSuspenseQuery({
    ...trpc.campaigns.list.queryOptions(),
    refetchInterval: 5_000,
  });
  const create = useMutation(
    trpc.campaigns.create.mutationOptions({
      onSuccess: async ({ id }) => {
        await queryClient.invalidateQueries(trpc.campaigns.list.pathFilter());
        await navigate({
          to: "/campaigns/$campaignId",
          params: { campaignId: id },
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <Page
      title="Campaigns"
      actions={
        <Button
          variant="primary"
          loading={create.isPending}
          onClick={() => create.mutate()}
        >
          New campaign
        </Button>
      }
    >
      {campaigns.length ? (
        <ul className="-mx-3 flex flex-col">
          {campaigns.map((item) => (
            <CampaignRow key={item.id} item={item} />
          ))}
        </ul>
      ) : (
        <EmptyNote>
          No campaigns yet. Import your contacts, then write the first one.
        </EmptyNote>
      )}
    </Page>
  );
}
