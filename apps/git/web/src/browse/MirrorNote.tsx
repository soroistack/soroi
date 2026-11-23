import { api } from "../app/api";
import { refresh } from "../app/router";
import type { RepoContext } from "../app/types";
import { Icon } from "../ui/Icon";
import { RelativeTime } from "../ui/RelativeTime";
import { useAction } from "../ui/useAction";

export function MirrorNote({ repo }: { repo: RepoContext }) {
  const sync = useAction(async () => {
    await api("POST", `/api/repos/${repo.namespace}/${repo.name}/mirror/sync`);
    await refresh();
  });
  if (!repo.mirrorUrl) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-fg-muted">
      <Icon name="mirror" className="size-3.5 text-ion" />
      Mirror of
      <a href={repo.mirrorUrl} target="_blank" rel="noreferrer noopener" className="rounded-chip font-mono break-all text-fg hover:underline">
        {repo.mirrorUrl.replace(/^https:\/\//, "")}
      </a>
      {repo.mirrorSyncedAt && (
        <>
          · synced <RelativeTime unix={repo.mirrorSyncedAt} />
        </>
      )}
      {(repo.mirrorError || sync.error) && <span className="text-danger">· {sync.error || repo.mirrorError}</span>}
      {repo.role !== "read" && (
        <button onClick={() => sync.run()} disabled={sync.busy} className="cursor-pointer rounded-chip text-accent hover:underline disabled:opacity-50">
          {sync.busy ? "Syncing" : "Sync now"}
        </button>
      )}
    </p>
  );
}
