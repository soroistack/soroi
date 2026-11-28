import type { Hunk } from "~/features/browse/browse";
import type { LineReview, ReviewComment } from "~/features/browse/review";
import { InlineThread } from "~/features/browse/components/InlineThread";
import { anchor, lineBg, marker, numBg } from "~/features/browse/diff-style";

interface Props {
  hunks: Hunk[];
  path: string;
  comments: ReviewComment[];
  review?: LineReview;
  formAt: string;
  setFormAt: (key: string) => void;
}

export function InlineDiffBody({
  hunks,
  path,
  comments,
  review,
  formAt,
  setFormAt,
}: Props) {
  return (
    <table className="w-full border-collapse">
      <tbody>
        {hunks.map((h, hi) => [
          <tr key={`h${hi}`} className="bg-accent/5 text-fg-subtle">
            <td colSpan={3} className="px-3 py-1.5">
              {h.header}
            </td>
          </tr>,
          ...h.lines.flatMap((l, li) => {
            const at = anchor(l);
            const key = `${at.side}:${at.line}`;
            const here = comments.filter(
              (c) => c.side === at.side && c.line === at.line,
            );
            const canAdd = review?.canComment && at.line > 0;
            const rows = [
              <tr key={`${hi}-${li}`} className={`group ${lineBg[l.k]}`}>
                <td
                  className={`relative w-px px-2 text-right select-none ${numBg[l.k]}`}
                >
                  {canAdd && (
                    <button
                      type="button"
                      onClick={() => setFormAt(key)}
                      className="rounded-r-chip bg-accent text-accent-ink absolute inset-y-0 left-0 hidden w-5 cursor-pointer items-center justify-center font-sans font-semibold group-hover:flex focus-visible:flex"
                      aria-label="Comment on this line"
                    >
                      +
                    </button>
                  )}
                  {l.o ?? ""}
                </td>
                <td
                  className={`border-line w-px border-r px-2 text-right select-none ${numBg[l.k]}`}
                >
                  {l.n ?? ""}
                </td>
                <td className="text-fg pr-4 whitespace-pre">
                  <span
                    className={`inline-block w-5 pl-1.5 select-none ${marker[l.k]}`}
                  >
                    {l.k === " " ? "" : l.k}
                  </span>
                  {l.t}
                </td>
              </tr>,
            ];
            if (review && (here.length > 0 || formAt === key)) {
              rows.push(
                <tr key={`${hi}-${li}-c`}>
                  <td colSpan={3} className="border-line bg-canvas/60 border-y">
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
  );
}
