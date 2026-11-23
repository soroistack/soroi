import { useState } from "react";
import type { DiffLine, FileDiff, RepoContext } from "../app/types";
import { Icon } from "../ui/Icon";
import { Link } from "../ui/Link";
import { InlineThread } from "./InlineThread";
import type { LineReview } from "./review";
import { blobUrl } from "./urls";

const statusLabel = { added: "Added", deleted: "Deleted", modified: "", renamed: "Renamed" };

const lineBg = { "+": "bg-add-bg", "-": "bg-del-bg", " ": "" };
const numBg = { "+": "bg-add-strong", "-": "bg-del-strong", " ": "" };

// A removed line is commented on the old side. Added and context lines use the new side.
function anchor(l: DiffLine): { side: "old" | "new"; line: number } {
  return l.k === "-" ? { side: "old", line: l.o ?? 0 } : { side: "new", line: l.n ?? 0 };
}

type Props = { file: FileDiff; repo: RepoContext; sha: string; review?: LineReview };

export function DiffFileView({ file, repo, sha, review }: Props) {
  const path = file.status === "deleted" ? file.oldPath : file.newPath;
  const comments = review?.comments.filter((c) => c.path === path) ?? [];
  const [open, setOpen] = useState(file.additions + file.deletions < 1500 || comments.length > 0);
  const [formAt, setFormAt] = useState("");

  return (
    <div id={"diff-" + path} className="scroll-mt-16 overflow-hidden rounded-lg border border-line bg-panel">
      <div className="flex items-center gap-2 border-b border-line bg-raised px-3 py-2 text-sm">
        <button onClick={() => setOpen((o) => !o)} className="text-muted hover:text-fg" aria-label={open ? "Collapse" : "Expand"}>
          <Icon name="chevron" className={`size-4 transition-transform ${open ? "rotate-90" : ""}`} />
        </button>
        <span className="min-w-0 flex-1 truncate font-mono text-xs">
          {file.status === "renamed" ? (
            <>
              <span className="text-muted">{file.oldPath}</span> to {file.newPath}
            </>
          ) : (
            path
          )}
        </span>
        {comments.length > 0 && (
          <span className="flex items-center gap-1 text-xs text-muted">
            <Icon name="comment" className="size-3.5" />
            {comments.length}
          </span>
        )}
        {statusLabel[file.status] && <span className="text-xs text-muted">{statusLabel[file.status]}</span>}
        <span className="font-mono text-xs text-add">+{file.additions}</span>
        <span className="font-mono text-xs text-del">-{file.deletions}</span>
        {file.status !== "deleted" && (
          <Link href={blobUrl(repo, sha, file.newPath)} className="text-xs text-muted hover:text-fg">
            View
          </Link>
        )}
      </div>
      {open && (
        <div className="overflow-x-auto font-mono text-xs leading-5">
          {file.binary && <p className="px-4 py-3 font-sans text-sm text-muted">Binary file changed.</p>}
          {!file.binary && file.hunks.length === 0 && <p className="px-4 py-3 font-sans text-sm text-muted">No content changes.</p>}
          <table className="w-full border-collapse">
            <tbody>
              {file.hunks.map((h, hi) => [
                <tr key={`h${hi}`} className="bg-raised text-faint">
                  <td colSpan={3} className="px-3 py-1">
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
                      <td className={`relative w-px select-none px-2 text-right text-faint ${numBg[l.k]}`}>
                        {canAdd && (
                          <button
                            onClick={() => setFormAt(key)}
                            className="absolute inset-y-0 left-0 hidden w-4 items-center justify-center rounded-sm bg-accent text-accent-fg group-hover:flex"
                            aria-label="Comment on this line"
                          >
                            +
                          </button>
                        )}
                        {l.o ?? ""}
                      </td>
                      <td className={`w-px select-none px-2 text-right text-faint ${numBg[l.k]}`}>{l.n ?? ""}</td>
                      <td className="pr-4 whitespace-pre">
                        <span className="inline-block w-4 select-none text-faint">{l.k === " " ? "" : l.k}</span>
                        {l.t}
                      </td>
                    </tr>,
                  ];
                  if (review && (here.length > 0 || formAt === key)) {
                    rows.push(
                      <tr key={`${hi}-${li}-c`}>
                        <td colSpan={3}>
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
          {file.truncated && <p className="px-4 py-3 font-sans text-sm text-muted">This file has more changes than can be shown.</p>}
        </div>
      )}
    </div>
  );
}
