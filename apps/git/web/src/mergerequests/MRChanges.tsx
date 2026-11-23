import { api } from "../app/api";
import { refresh } from "../app/router";
import type { PageOf } from "../app/types";
import { DiffFileView } from "../browse/DiffFileView";
import { DiffStat } from "../browse/DiffStat";
import type { LineReview } from "../browse/review";
import { mrApi } from "../browse/urls";
import { EmptyState } from "../ui/EmptyState";

export function MRChanges({ page }: { page: PageOf<"mergeRequest"> }) {
  const { repo, viewer } = page;
  const { mergeRequest: mr, diff, comments, canComment, headSha } = page.data;
  if (!diff || diff.files.length === 0) return <EmptyState title="No changes" icon="file" />;

  const review: LineReview = {
    comments: comments.filter((c) => c.path),
    canComment: canComment && mr.state === "open",
    viewer: viewer?.username ?? null,
    canModerate: repo.role === "admin",
    onAdd: async (path, side, line, body) => {
      await api("POST", `${mrApi(repo, mr.number)}/comments`, { body, path, side, line });
      await refresh();
    },
    onDelete: async (id) => {
      await api("DELETE", `${mrApi(repo, mr.number)}/comments/${id}`);
      await refresh();
    },
  };
  const additions = diff.files.reduce((n, f) => n + f.additions, 0);
  const deletions = diff.files.reduce((n, f) => n + f.deletions, 0);
  return (
    <div>
      <DiffStat files={diff.files.length} additions={additions} deletions={deletions}>
        {review.canComment && <span className="text-fg-subtle">Hover a line number and press + to comment</span>}
      </DiffStat>
      <div className="space-y-4">
        {diff.files.map((f, i) => (
          <DiffFileView key={i} file={f} repo={repo} sha={headSha} review={review} />
        ))}
      </div>
      {diff.truncated && <p className="mt-4 text-center text-sm text-fg-muted">This diff is too large to show in full.</p>}
    </div>
  );
}
