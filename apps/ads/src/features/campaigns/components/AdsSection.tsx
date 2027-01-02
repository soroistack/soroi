import type { CampaignDetailData } from "~/platform/router-types";
import { useState } from "react";
import { Button } from "@soroi/ui";
import { Plus } from "lucide-react";
import { AdPreview } from "~/features/campaigns/components/AdPreview";
import { NewAdDialog } from "~/features/campaigns/components/NewAdDialog";

export function AdsSection({ data }: { data: CampaignDetailData }) {
  const [adding, setAdding] = useState(false);
  const boost = data.campaign.postId !== null;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        {boost ? (
          <h2 className="font-medium">Boosted post</h2>
        ) : (
          <h2 className="font-medium">
            Ads{" "}
            <span className="text-fg-subtle font-normal">
              {data.ads.length}
            </span>
          </h2>
        )}
        {boost || data.campaign.ended || !data.account.demo ? null : (
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus />
            New ad from Posts
          </Button>
        )}
      </div>
      {data.ads.length === 0 ? (
        <p className="text-fg-muted text-sm">
          This campaign has no text ads to show here.
        </p>
      ) : null}
      <ul className="grid gap-3 sm:grid-cols-2">
        {data.ads.map((ad) => (
          <li
            key={ad.id}
            className="rounded-panel bg-surface flex flex-col overflow-hidden"
          >
            <AdPreview
              ad={ad}
              platform={data.account.platform}
              className="flex-1"
            />
            {ad.postTitle ? (
              <p className="text-fg-subtle text-caption px-4 pb-3">
                From the post “{ad.postTitle}”
              </p>
            ) : null}
          </li>
        ))}
      </ul>
      {adding ? (
        <NewAdDialog data={data} onClose={() => setAdding(false)} />
      ) : null}
    </section>
  );
}
