import type { CampaignDetailData } from "~/platform/router-types";
import { useState } from "react";
import { appUrl } from "@soroi/suite/urls";
import { Button, Modal, buttonVariants, cn, inputClasses } from "@soroi/ui";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { AdPreview } from "~/features/campaigns/components/AdPreview";
import { useCampaignChange } from "~/features/campaigns/components/use-campaign-change";
import { adLink } from "~/features/posts-link/ad-link";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

// Pick a Soroi Posts post and one of its copies. The ad uses the copy and the post's link with UTM tags.
export function NewAdDialog({
  data,
  onClose,
}: {
  data: CampaignDetailData;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const posts = useQuery(trpc.posts.list.queryOptions());
  const { createAd } = useCampaignChange();
  const [postId, setPostId] = useState<string | null>(null);
  const [copyId, setCopyId] = useState<string | null>(null);
  const list = posts.data ?? [];
  const post = list.find((row) => row.id === postId) ?? list[0];
  const copy =
    post?.copies.find((row) => row.id === copyId) ??
    post?.copies.find((row) => row.id === post.pickedCopyId) ??
    post?.copies[0];

  return (
    <Modal title="New ad from Soroi Posts" onClose={onClose} wide>
      {posts.isPending ? (
        <p className="text-fg-subtle text-sm">Loading posts…</p>
      ) : !post ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-fg-muted text-sm">
            This workspace has no posts yet. Make one in Soroi Posts, then come
            back here.
          </p>
          <a
            href={appUrl("posts", SOROI_DOMAIN, "/new")}
            className={buttonVariants({ variant: "primary" })}
          >
            Open Soroi Posts
          </a>
        </div>
      ) : (
        <form
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (!copy) return;
            createAd.mutate(
              {
                accountId: data.account.id,
                campaignId: data.campaign.id,
                postId: post.id,
                copyId: copy.id,
              },
              {
                onSuccess: () => {
                  toast.success("Ad added.");
                  onClose();
                },
              },
            );
          }}
        >
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Post</span>
            <select
              value={post.id}
              onChange={(event) => {
                setPostId(event.target.value);
                setCopyId(null);
              }}
              className={cn(inputClasses, "h-10")}
            >
              {list.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.title}
                </option>
              ))}
            </select>
          </label>
          {post.copies.length > 1 ? (
            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1.5 text-sm font-medium">Copy</legend>
              {post.copies.map((row) => (
                <label
                  key={row.id}
                  className={cn(
                    "rounded-control flex cursor-pointer items-start gap-3 px-3 py-2 text-sm",
                    row.id === copy?.id ? "bg-raised" : "hover:bg-raised/50",
                  )}
                >
                  <input
                    type="radio"
                    name="copy"
                    checked={row.id === copy?.id}
                    onChange={() => setCopyId(row.id)}
                    className="accent-accent mt-1"
                  />
                  <span className="flex flex-col">
                    <span className="font-medium">{row.headline}</span>
                    <span className="text-fg-muted line-clamp-1">
                      {row.body}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
          ) : null}
          {copy ? (
            <AdPreview
              className="bg-raised/60 rounded-control"
              platform={data.account.platform}
              ad={{
                headline: copy.headline,
                body: copy.body,
                cta: copy.cta,
                link: adLink(
                  post.link,
                  data.account.platform,
                  data.campaign.name,
                ),
                postId: post.id,
                postTitle: post.title,
              }}
            />
          ) : null}
          <p className="text-fg-subtle text-caption">
            The ad shares the campaign's daily budget, so the month's forecast
            stays the same.
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={!copy || createAd.isPending}
            >
              Add the ad
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
