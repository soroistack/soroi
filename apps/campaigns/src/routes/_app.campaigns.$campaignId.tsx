import { createFileRoute } from "@tanstack/react-router";
import { CampaignPage } from "~/features/campaigns/components/CampaignPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/campaigns/$campaignId")({
  loader: async ({ context: { queryClient, trpc }, params }) => {
    const [campaign] = await Promise.all([
      notFoundOnMissing(
        queryClient.ensureQueryData(
          trpc.campaigns.get.queryOptions({ id: params.campaignId }),
        ),
      ),
      queryClient.ensureQueryData(trpc.settings.get.queryOptions()),
    ]);
    return { subject: campaign.subject };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.subject || "Campaign"} · Soroi Campaigns` }],
  }),
  component: CampaignPage,
});
