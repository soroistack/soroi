import type { FileDiff, RepoHeader } from "~/features/browse/browse";
import type { LineReview } from "~/features/browse/review";
import type { BadgeTone } from "~/ui/Badge";
import { useState } from "react";
import { InlineDiffBody } from "~/features/browse/components/InlineDiffBody";
import { SplitDiffBody } from "~/features/browse/components/SplitDiffBody";
import { useDiffMode } from "~/features/browse/diff-mode";
import { blobUrl } from "~/features/browse/urls";
import { Badge } from "~/ui/Badge";
import { Icon } from "~/ui/Icon";
import { Link } from "~/ui/Link";
import { panel } from "~/ui/panel";

const statusLabel = {
  added: "Added",
  deleted: "Deleted",
  modified: "",
  renamed: "Renamed",
};
const statusTone: Record<FileDiff["status"], BadgeTone> = {
  added: "ion",
  deleted: "danger",
  modified: "neutral",
  renamed: "neutral",
};

// With a review, the diff shows line comments and lets the viewer add one.
export function DiffFileView({
  file,
  repo,
  sha,
  review,
}: {
  file: FileDiff;
  repo: Pick<RepoHeader, "namespace" | "name">;
  sha: string;
  review?: LineReview;
}) {
  const path = file.status === "deleted" ? file.oldPath : file.newPath;
  const comments = review?.comments.filter((c) => c.path === path) ?? [];
  const [open, setOpen] = useState(
    file.additions + file.deletions < 1500 || comments.length > 0,
  );
  const [formAt, setFormAt] = useState("");
  const mode = useDiffMode();
  const body = { hunks: file.hunks, path, comments, review, formAt, setFormAt };

  return (
    <div
      id={`diff-${path}`}
      className={`${panel} @container scroll-mt-20 overflow-hidden`}
    >
      <div
        className={`bg-raised/40 flex items-center gap-2 py-1.5 pr-2 pl-1.5 text-sm ${open ? "border-line border-b" : ""}`}
      >
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="rounded-chip text-fg-muted hover:bg-raised hover:text-fg grid size-7 shrink-0 cursor-pointer place-items-center transition-colors"
          aria-label={open ? "Collapse" : "Expand"}
        >
          <Icon
            name="chevron"
            className={`size-4 transition-transform ${open ? "rotate-90" : ""}`}
          />
        </button>
        <span className="text-fg min-w-0 flex-1 truncate font-mono text-xs">
          {file.status === "renamed" ? (
            <>
              <span className="text-fg-muted">{file.oldPath}</span> to{" "}
              {file.newPath}
            </>
          ) : (
            path
          )}
        </span>
        {comments.length > 0 && (
          <span className="text-fg-muted flex items-center gap-1 text-xs">
            <Icon name="comment" className="size-3.5" />
            {comments.length}
          </span>
        )}
        {statusLabel[file.status] && (
          <span className="hidden sm:inline-flex">
            <Badge tone={statusTone[file.status]}>
              {statusLabel[file.status]}
            </Badge>
          </span>
        )}
        <span className="shrink-0 font-mono text-xs">
          <span className="text-add">+{file.additions}</span>{" "}
          <span className="text-del">-{file.deletions}</span>
        </span>
        {file.status !== "deleted" && (
          <Link
            href={blobUrl(repo, sha, file.newPath)}
            className="rounded-chip text-fg-muted hover:bg-raised hover:text-fg flex h-7 shrink-0 items-center px-2 text-xs transition-colors"
          >
            View
          </Link>
        )}
      </div>
      {open && (
        <div className="overflow-x-auto font-mono text-xs leading-5">
          {file.binary && (
            <p className="text-fg-muted px-4 py-3 font-sans text-sm">
              Binary file changed.
            </p>
          )}
          {!file.binary && file.hunks.length === 0 && (
            <p className="text-fg-muted px-4 py-3 font-sans text-sm">
              No content changes.
            </p>
          )}
          {mode === "split" ? (
            <SplitDiffBody {...body} />
          ) : (
            <InlineDiffBody {...body} />
          )}
          {file.truncated && (
            <p className="text-fg-muted px-4 py-3 font-sans text-sm">
              This file has more changes than can be shown.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
