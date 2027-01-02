import { createFileRoute } from "@tanstack/react-router";
import { CampaignsPage } from "~/features/campaigns/components/CampaignsPage";

export const Route = createFileRoute("/_app/campaigns/")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.campaigns.list.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "Campaigns · Soroi Campaigns" }] }),
  component: CampaignsPage,
});
