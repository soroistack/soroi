import { createFileRoute } from "@tanstack/react-router";
import { CampaignPage } from "~/features/campaigns/components/CampaignPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/c/$accountId/$campaignId")({
  loader: async ({ context, params }) => {
    const [detail] = await Promise.all([
      notFoundOnMissing(
        context.queryClient.ensureQueryData(
          context.trpc.campaigns.detail.queryOptions(params),
        ),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.budget.month.queryOptions(),
      ),
    ]);
    return { title: detail.campaign.name };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.title ?? "Campaign"} · Soroi Ads` }],
  }),
  component: CampaignPage,
});
