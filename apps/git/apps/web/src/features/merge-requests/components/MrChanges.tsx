import type { RepoHeader } from "~/features/browse/browse";
import type { LineReview } from "~/features/browse/review";
import type { MrPageData } from "~/features/merge-requests/merge-requests";
import { useMutation } from "@tanstack/react-query";
import { useViewer } from "~/features/accounts/use-viewer";
import { DiffFileView } from "~/features/browse/components/DiffFileView";
import { DiffStat } from "~/features/browse/components/DiffStat";
import { providerName } from "~/features/integrations/integrations";
import { useMrRefresh } from "~/features/merge-requests/use-mr-refresh";
import { useTRPC } from "~/platform/trpc-client";
import { EmptyState } from "~/ui/EmptyState";

export function MrChanges({
  repo,
  data,
}: {
  repo: RepoHeader;
  data: MrPageData;
}) {
  const viewer = useViewer();
  const trpc = useTRPC();
  const refresh = useMrRefresh();
  const add = useMutation(trpc.mergeRequests.comment.mutationOptions());
  const remove = useMutation(
    trpc.mergeRequests.deleteComment.mutationOptions(),
  );
  const { mergeRequest: mr, diff, comments, canLineComment, headSha } = data;
  if (!diff || diff.files.length === 0)
    return <EmptyState title="No changes" icon="file" />;

  const target = { ns: repo.namespace, name: repo.name, number: mr.number };
  const review: LineReview = {
    comments: comments.filter((c) => c.path),
    canComment: canLineComment && mr.state === "open",
    viewer: viewer?.username ?? null,
    canModerate: !mr.external && repo.role === "admin",
    onAdd: async (path, side, line, body) => {
      await add.mutateAsync({ ...target, body, path, side, line });
      await refresh();
    },
    onDelete: async (id) => {
      await remove.mutateAsync({ ...target, id });
      await refresh();
    },
  };
  const additions = diff.files.reduce((n, f) => n + f.additions, 0);
  const deletions = diff.files.reduce((n, f) => n + f.deletions, 0);
  return (
    <div>
      <DiffStat
        files={diff.files.length}
        additions={additions}
        deletions={deletions}
      >
        {review.canComment && (
          <span className="text-fg-subtle">
            Hover a line number and press + to comment
          </span>
        )}
        {mr.external && (
          <span className="text-fg-subtle">
            Line comments are read only here. Comment on lines in{" "}
            {providerName(mr.external.provider)}.
          </span>
        )}
      </DiffStat>
      <div className="space-y-4">
        {diff.files.map((f) => (
          <DiffFileView
            key={`${f.oldPath}:${f.newPath}`}
            file={f}
            repo={repo}
            sha={headSha}
            review={review}
          />
        ))}
      </div>
      {diff.truncated && (
        <p className="text-fg-muted mt-4 text-center text-sm">
          This diff is too large to show in full.
        </p>
      )}
    </div>
  );
}
