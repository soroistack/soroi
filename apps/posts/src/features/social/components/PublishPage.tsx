import type { ExportItem } from "~/features/export/export-item";
import type { ProfileNetwork } from "~/features/social/network";
import { useRef, useState } from "react";
import { Button, buttonVariants } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { flushSync } from "react-dom";
import { toast } from "sonner";
import { ExportStage } from "~/features/export/components/ExportStage";
import { exportItems } from "~/features/export/export-item";
import { formatById } from "~/features/export/formats";
import { renderAll, toBase64 } from "~/features/export/render-png";
import { campaignSlug } from "~/features/export/utm";
import { usePost } from "~/features/posts/use-post";
import { PublishAccount } from "~/features/social/components/PublishAccount";
import { PublishedRow } from "~/features/social/components/PublishedRow";
import { isProfileNetwork, PROFILE_NETWORKS } from "~/features/social/network";
import { publishText } from "~/features/social/publish-text";
import { useTRPC } from "~/platform/trpc-client";

const POLL_MS = 10_000;

export function PublishPage() {
  const { postId } = useParams({ from: "/_app/p/$postId" });
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = usePost(postId);
  const { data: profiles } = useSuspenseQuery(
    trpc.social.profiles.queryOptions(),
  );
  const { data: published } = useSuspenseQuery({
    ...trpc.social.ofPost.queryOptions({ postId }),
    refetchInterval: POLL_MS,
  });
  const [picked, setPicked] = useState<string[]>([]);
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [stage, setStage] = useState<ExportItem[]>([]);
  const [busy, setBusy] = useState(false);
  const nodes = useRef(new Map<string, HTMLDivElement>());
  const queue = useMutation(trpc.social.queuePost.mutationOptions());

  const { post, designs, copies, language } = data;
  const design =
    designs.find((item) => item.id === post.pickedDesignId) ?? designs[0];
  const copy =
    copies.find((item) => item.id === post.pickedCopyId) ?? copies[0] ?? null;
  const accounts = profiles.flatMap((profile) =>
    isProfileNetwork(profile.network)
      ? [{ ...profile, network: profile.network }]
      : [],
  );
  const chosen = accounts.filter((account) => picked.includes(account.id));
  const textOf = (account: { id: string; network: ProfileNetwork }) =>
    texts[account.id] ?? publishText(account.network, post, copy);

  if (!design || !copy || accounts.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col items-start gap-3 px-4 py-10 sm:px-8">
        <p className="font-medium">
          {accounts.length === 0
            ? "Add your accounts first"
            : "Make a design and a copy first"}
        </p>
        {accounts.length === 0 ? (
          <Link
            to="/settings"
            className={buttonVariants({ variant: "secondary" })}
          >
            Go to settings
          </Link>
        ) : (
          <Link
            to="/p/$postId"
            params={{ postId }}
            className={buttonVariants({ variant: "secondary" })}
          >
            Go to designs
          </Link>
        )}
      </div>
    );
  }

  // The pictures are made here in the browser, one per size, like an export.
  async function send() {
    if (!design || !copy) return;
    const formatIds = [
      ...new Set(chosen.map((row) => PROFILE_NETWORKS[row.network].formatId)),
    ];
    const items = exportItems({
      slug: campaignSlug(post.title),
      spec: design.spec,
      copies: [copy],
      formats: formatIds.map(formatById),
      folders: false,
    });
    setBusy(true);
    flushSync(() => setStage(items));
    try {
      const files = await renderAll(
        items.map((item) => ({
          node: nodes.current.get(item.key)!,
          width: item.format.width,
          height: item.format.height,
          fileName: item.fileName,
          spec: item.spec,
        })),
      );
      await queue.mutateAsync({
        postId,
        pictures: await Promise.all(files.map((file) => toBase64(file.blob))),
        items: chosen.map((row) => ({
          profileId: row.id,
          text: textOf(row),
          picture: formatIds.indexOf(PROFILE_NETWORKS[row.network].formatId),
        })),
      });
      setPicked([]);
      toast.success("In the queue. Send it from the Posts app.");
      await queryClient.invalidateQueries();
    } catch (error) {
      console.error(error);
      toast.error(
        queue.error?.message ?? "The post was not queued. Try again.",
      );
    } finally {
      setStage([]);
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-6 sm:px-8">
      <section className="flex flex-col items-start gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-sm font-semibold">Post it on your accounts</h2>
          <p className="text-fg-subtle text-caption">
            Pick the accounts. The Posts app on your computer then fills each
            one in, and your Enter sends it.
          </p>
        </div>
        <ul className="rounded-panel bg-surface divide-line w-full max-w-4xl divide-y">
          {accounts.map((account) => (
            <PublishAccount
              key={account.id}
              network={account.network}
              handle={account.handle}
              picked={picked.includes(account.id)}
              text={textOf(account)}
              spec={design.spec}
              copy={copy}
              brand={post.brand}
              language={language}
              onPick={(on) =>
                setPicked((ids) =>
                  on
                    ? [...ids, account.id]
                    : ids.filter((id) => id !== account.id),
                )
              }
              onText={(text) =>
                setTexts((all) => ({ ...all, [account.id]: text }))
              }
            />
          ))}
        </ul>
        <Button
          variant="primary"
          loading={busy}
          disabled={busy || chosen.length === 0}
          onClick={() => void send()}
        >
          {chosen.length > 1
            ? `Add ${chosen.length} posts to the queue`
            : "Add to the queue"}
        </Button>
      </section>
      {published.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold">From this post</h2>
          <ul className="rounded-panel bg-surface divide-line max-w-4xl divide-y">
            {published.map((item) => (
              <PublishedRow key={item.id} item={item} />
            ))}
          </ul>
        </section>
      ) : null}
      <ExportStage
        items={stage}
        brand={post.brand}
        language={language}
        nodes={nodes.current}
      />
    </div>
  );
}
