import type { AdAccount } from "~/features/accounts/server/schema";
import type { ChangeValue } from "~/features/changes/change";
import type { DbOrTx } from "~/platform/db";
import { platformApi } from "~/features/platforms/server/platform-api";
import { adLink } from "~/features/posts-link/ad-link";
import { findPostCopy } from "~/features/posts-link/server/service";

// A new ad from a post and one of its copies, for a campaign.
export async function adFromPost(
  db: DbOrTx,
  account: AdAccount,
  input: { campaignId: string; postId: string; copyId?: string },
): Promise<ChangeValue> {
  const { post, copy } = await findPostCopy(
    db,
    account.workspaceId,
    input.postId,
    input.copyId,
  );
  const campaigns = await platformApi(db, account).campaigns(account);
  const campaign = campaigns.find((row) => row.id === input.campaignId);
  return {
    kind: "ad",
    headline: copy.headline,
    body: copy.body,
    cta: copy.cta,
    link: adLink(post.link, account.platform, campaign?.name ?? post.title),
    postId: post.id,
    postTitle: post.title,
  };
}
