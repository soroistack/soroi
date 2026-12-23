import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { EditorPage } from "~/features/campaigns/components/EditorPage";
import { ResultsPage } from "~/features/campaigns/components/ResultsPage";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/campaigns/$campaignId");

export function CampaignPage() {
  const trpc = useTRPC();
  const { campaignId } = route.useParams();
  const { data: campaign } = useSuspenseQuery({
    ...trpc.campaigns.get.queryOptions({ id: campaignId }),
    refetchInterval: ({ state: { data } }) =>
      data && (data.results.underway || data.status === "scheduled")
        ? 2_000
        : false,
  });
  return campaign.status === "draft" ? (
    <EditorPage key={campaign.id} campaign={campaign} />
  ) : (
    <ResultsPage key={campaign.id} campaign={campaign} />
  );
}
