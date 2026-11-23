import { api } from "../app/api";
import { refresh } from "../app/router";
import type { RepoContext } from "../app/types";
import { Button } from "../ui/Button";
import { FormError } from "../ui/FormError";
import { SectionHeader } from "../ui/SectionHeader";
import { useAction } from "../ui/useAction";

export function MirrorSection({ repo }: { repo: RepoContext }) {
  const stop = useAction(async () => {
    await api("DELETE", `/api/repos/${repo.namespace}/${repo.name}/mirror`);
    await refresh();
  });
  if (!repo.mirrorUrl) return null;
  return (
    <section>
      <SectionHeader
        title="Mirror"
        description={
          <>
            This repository fetches from <span className="font-mono text-xs">{repo.mirrorUrl}</span> on a timer (every 10 minutes by default) and refuses pushes.
          </>
        }
      />
      <div className="space-y-3 rounded-lg border border-line bg-panel p-4">
        <p className="text-sm text-muted">Stop mirroring to make it a normal repository that accepts pushes. The stored token is deleted.</p>
        <FormError message={stop.error} />
        <Button onClick={() => stop.run()} disabled={stop.busy}>
          Stop mirroring
        </Button>
      </div>
    </section>
  );
}
