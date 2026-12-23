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
      queryClient.ensureQueryData(trpc.contacts.tags.queryOptions()),
    ]);
    // The first paint has the number of people, or the results.
    if (campaign.status === "draft") {
      await queryClient.ensureQueryData(
        trpc.contacts.audience.queryOptions({ tags: campaign.tags }),
      );
    } else {
      await queryClient.ensureQueryData(
        trpc.campaigns.recipients.queryOptions({ id: campaign.id, query: "" }),
      );
    }
    return { subject: campaign.subject };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.subject || "New campaign"} · Soroi Campaigns` },
    ],
  }),
  component: CampaignPage,
});
