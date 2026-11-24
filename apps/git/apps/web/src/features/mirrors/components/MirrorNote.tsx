import type { RepoHeader } from "~/features/browse/browse";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useTRPC } from "~/platform/trpc-client";
import { Icon } from "~/ui/Icon";
import { RelativeTime } from "~/ui/RelativeTime";

export function MirrorNote({ repo }: { repo: RepoHeader }) {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  // A sync can change every page of the repo, so all of its data loads again.
  const sync = useMutation(
    trpc.mirrors.sync.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: trpc.browse.pathKey(),
        });
        await router.invalidate();
      },
    }),
  );
  const mirror = repo.mirror;
  if (!mirror) return null;
  const error = sync.error?.message ?? mirror.error;
  return (
    <p className="text-fg-muted flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
      <Icon name="mirror" className="text-ion size-3.5" />
      Mirror of
      <a
        href={mirror.url}
        target="_blank"
        rel="noreferrer noopener"
        className="rounded-chip text-fg font-mono break-all hover:underline"
      >
        {mirror.url.replace(/^https:\/\//, "")}
      </a>
      {mirror.syncedAt && (
        <>
          · synced <RelativeTime unix={mirror.syncedAt} />
        </>
      )}
      {error && <span className="text-danger">· {error}</span>}
      {repo.role !== "read" && (
        <button
          type="button"
          onClick={() => sync.mutate({ ns: repo.namespace, name: repo.name })}
          disabled={sync.isPending}
          className="rounded-chip text-accent cursor-pointer hover:underline disabled:opacity-50"
        >
          {sync.isPending ? "Syncing" : "Sync now"}
        </button>
      )}
    </p>
  );
}
