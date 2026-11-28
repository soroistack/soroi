import type { RepoHeader } from "~/features/browse/browse";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { providerName } from "~/features/integrations/integrations";
import { useTRPC } from "~/platform/trpc-client";
import { Icon } from "~/ui/Icon";
import { RelativeTime } from "~/ui/RelativeTime";

export function LinkedNote({ repo }: { repo: RepoHeader }) {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  // A sync can change every page of the repo, so all of its data loads again.
  const sync = useMutation(
    trpc.linked.sync.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: trpc.browse.pathKey(),
        });
        await router.invalidate();
      },
    }),
  );
  const linked = repo.linked;
  if (!linked) return null;
  const error = sync.error?.message ?? linked.error;
  return (
    <p className="text-fg-muted flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
      <Icon name="link" className="text-ion size-3.5" />
      Linked to {providerName(linked.provider)}
      <a
        href={linked.webUrl}
        target="_blank"
        rel="noreferrer noopener"
        className="rounded-chip text-fg font-mono break-all hover:underline"
      >
        {linked.path}
      </a>
      <span>· pushes and merges go there first</span>
      {linked.syncedAt && (
        <span>
          · synced <RelativeTime unix={linked.syncedAt} />
        </span>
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
