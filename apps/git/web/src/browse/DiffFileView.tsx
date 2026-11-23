import { useState } from "react";
import type { FileDiff, RepoContext } from "../app/types";
import { Badge, type BadgeTone } from "../ui/Badge";
import { Icon } from "../ui/Icon";
import { Link } from "../ui/Link";
import { panel } from "../ui/panel";
import { useDiffMode } from "./diffMode";
import { anchor, lineBg, marker, numBg } from "./diffStyle";
import { InlineThread } from "./InlineThread";
import { SplitDiffBody } from "./SplitDiffBody";
import type { LineReview } from "./review";
import { blobUrl } from "./urls";

const statusLabel = { added: "Added", deleted: "Deleted", modified: "", renamed: "Renamed" };
const statusTone: Record<FileDiff["status"], BadgeTone> = { added: "ion", deleted: "danger", modified: "neutral", renamed: "neutral" };


type Props = { file: FileDiff; repo: RepoContext; sha: string; review?: LineReview };

export function DiffFileView({ file, repo, sha, review }: Props) {
  const path = file.status === "deleted" ? file.oldPath : file.newPath;
  const comments = review?.comments.filter((c) => c.path === path) ?? [];
  const [open, setOpen] = useState(file.additions + file.deletions < 1500 || comments.length > 0);
  const [formAt, setFormAt] = useState("");
  const mode = useDiffMode();

  return (
    <div id={"diff-" + path} className={`${panel} @container scroll-mt-20 overflow-hidden`}>
      <div className={`flex items-center gap-2 bg-raised/40 py-1.5 pr-2 pl-1.5 text-sm ${open ? "border-b border-line" : ""}`}>
        <button
          onClick={() => setOpen((o) => !o)}
          className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-chip text-fg-muted transition-colors hover:bg-raised hover:text-fg"
          aria-label={open ? "Collapse" : "Expand"}
        >
          <Icon name="chevron" className={`size-4 transition-transform ${open ? "rotate-90" : ""}`} />
        </button>
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-fg">
          {file.status === "renamed" ? (
            <>
              <span className="text-fg-muted">{file.oldPath}</span> to {file.newPath}
            </>
          ) : (
            path
          )}
        </span>
        {comments.length > 0 && (
          <span className="flex items-center gap-1 text-xs text-fg-muted">
            <Icon name="comment" className="size-3.5" />
            {comments.length}
          </span>
        )}
        {statusLabel[file.status] && (
          <span className="hidden sm:inline-flex">
            <Badge tone={statusTone[file.status]}>{statusLabel[file.status]}</Badge>
          </span>
        )}
        <span className="shrink-0 font-mono text-xs">
          <span className="text-add">+{file.additions}</span> <span className="text-del">-{file.deletions}</span>
        </span>
        {file.status !== "deleted" && (
          <Link
            href={blobUrl(repo, sha, file.newPath)}
            className="flex h-7 shrink-0 items-center rounded-chip px-2 text-xs text-fg-muted transition-colors hover:bg-raised hover:text-fg"
          >
            View
          </Link>
        )}
      </div>
      {open && (
        <div className="overflow-x-auto font-mono text-xs leading-5">
          {file.binary && <p className="px-4 py-3 font-sans text-sm text-fg-muted">Binary file changed.</p>}
          {!file.binary && file.hunks.length === 0 && <p className="px-4 py-3 font-sans text-sm text-fg-muted">No content changes.</p>}
          {mode === "split" && (
            <SplitDiffBody hunks={file.hunks} path={path} comments={comments} review={review} formAt={formAt} setFormAt={setFormAt} />
          )}
          {mode === "inline" && (
            <table className="w-full border-collapse">
              <tbody>
                {file.hunks.map((h, hi) => [
                  <tr key={`h${hi}`} className="bg-accent/5 text-fg-subtle">
                    <td colSpan={3} className="px-3 py-1.5">
                      {h.header}
                    </td>
                  </tr>,
                  ...h.lines.flatMap((l, li) => {
                    const at = anchor(l);
                    const key = `${at.side}:${at.line}`;
                    const here = comments.filter((c) => c.side === at.side && c.line === at.line);
                    const canAdd = review?.canComment && at.line > 0;
                    const rows = [
                      <tr key={`${hi}-${li}`} className={`group ${lineBg[l.k]}`}>
                        <td className={`relative w-px px-2 text-right select-none ${numBg[l.k]}`}>
                          {canAdd && (
                            <button
                              onClick={() => setFormAt(key)}
                              className="absolute inset-y-0 left-0 hidden w-5 cursor-pointer items-center justify-center rounded-r-chip bg-accent font-sans font-semibold text-accent-ink group-hover:flex focus-visible:flex"
                              aria-label="Comment on this line"
                            >
                              +
                            </button>
                          )}
                          {l.o ?? ""}
                        </td>
                        <td className={`w-px border-r border-line px-2 text-right select-none ${numBg[l.k]}`}>{l.n ?? ""}</td>
                        <td className="pr-4 whitespace-pre text-fg">
                          <span className={`inline-block w-5 pl-1.5 select-none ${marker[l.k]}`}>{l.k === " " ? "" : l.k}</span>
                          {l.t}
                        </td>
                      </tr>,
                    ];
                    if (review && (here.length > 0 || formAt === key)) {
                      rows.push(
                        <tr key={`${hi}-${li}-c`}>
                          <td colSpan={3} className="border-y border-line bg-canvas/60">
                            <InlineThread
                              comments={here}
                              review={review}
                              formOpen={formAt === key}
                              onAdd={async (body) => {
                                await review.onAdd(path, at.side, at.line, body);
                                setFormAt("");
                              }}
                              onClose={() => setFormAt("")}
                            />
                          </td>
                        </tr>,
                      );
                    }
                    return rows;
                  }),
                ])}
              </tbody>
            </table>
          )}
          {file.truncated && <p className="px-4 py-3 font-sans text-sm text-fg-muted">This file has more changes than can be shown.</p>}
        </div>
      )}
    </div>
  );
}
