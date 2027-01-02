import { useSuspenseQuery } from "@tanstack/react-query";
import { CampaignRow } from "~/features/campaigns/components/CampaignRow";
import { accountUrl } from "~/platform/account-links";
import { useTRPC } from "~/platform/trpc-client";
import { linkClasses } from "~/ui/link-classes";
import { Page } from "~/ui/Page";

export function CampaignsPage() {
  const trpc = useTRPC();
  const { data: campaigns } = useSuspenseQuery({
    ...trpc.campaigns.list.queryOptions(),
    refetchInterval: 5_000,
  });
  return (
    <Page
      title="Campaigns"
      description={
        <>
          Ask{" "}
          <a href={accountUrl("/agents")} className={linkClasses}>
            your agent
          </a>{" "}
          for a newsletter. It shows up here for you to read and send.
        </>
      }
    >
      <ul className="-mx-3 flex flex-col">
        {campaigns.map((item) => (
          <CampaignRow key={item.id} item={item} />
        ))}
      </ul>
    </Page>
  );
}
