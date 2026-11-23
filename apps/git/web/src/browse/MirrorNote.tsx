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
    <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
      <Icon name="mirror" className="size-3.5" />
      Mirror of
      <a href={repo.mirrorUrl} target="_blank" rel="noreferrer noopener" className="font-mono text-fg hover:underline">
        {repo.mirrorUrl.replace(/^https:\/\//, "")}
      </a>
      {repo.mirrorSyncedAt && (
        <>
          · synced <RelativeTime unix={repo.mirrorSyncedAt} />
        </>
      )}
      {(repo.mirrorError || sync.error) && <span className="text-del">· {sync.error || repo.mirrorError}</span>}
      {repo.role !== "read" && (
        <button onClick={() => sync.run()} disabled={sync.busy} className="text-accent hover:underline disabled:opacity-50">
          {sync.busy ? "Syncing" : "Sync now"}
        </button>
      )}
    </p>
  );
}
