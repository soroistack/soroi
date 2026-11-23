import type { DiffLine, Hunk, MRComment } from "../app/types";
import { anchor, lineBg, marker, numBg } from "./diffStyle";
import { InlineThread } from "./InlineThread";
import type { LineReview } from "./review";
import { splitRows } from "./splitRows";

type Props = {
  hunks: Hunk[];
  path: string;
  comments: MRComment[];
  review?: LineReview;
  formAt: string;
  setFormAt: (key: string) => void;
};

export function SplitDiffBody({ hunks, path, comments, review, formAt, setFormAt }: Props) {
  const cells = (l: DiffLine | undefined, number: number | undefined, edge: string) => {
    if (!l) return [<td key="n" className={`w-12 bg-raised/30 ${edge}`} />, <td key="c" className="bg-raised/30" />];
    const at = anchor(l);
    const key = `${at.side}:${at.line}`;
    const canAdd = review?.canComment && at.line > 0;
    return [
      <td key="n" className={`group/num relative w-12 px-2 text-right align-top select-none ${numBg[l.k]} ${edge}`}>
        {canAdd && (
          <button
            onClick={() => setFormAt(key)}
            className="absolute inset-y-0 left-0 hidden w-5 cursor-pointer items-center justify-center rounded-r-chip bg-accent font-sans font-semibold text-accent-ink group-hover/num:flex focus-visible:flex"
            aria-label="Comment on this line"
          >
            +
          </button>
        )}
        {number ?? ""}
      </td>,
      <td key="c" className={`pr-3 align-top break-all whitespace-pre-wrap text-fg ${lineBg[l.k]}`}>
        <span className={`inline-block w-5 pl-1.5 select-none ${marker[l.k]}`}>{l.k === " " ? "" : l.k}</span>
        {l.t}
      </td>,
    ];
  };

  return (
    <table className="w-full table-fixed border-collapse">
      <colgroup>
        <col className="w-12" />
        <col />
        <col className="w-12" />
        <col />
      </colgroup>
      <tbody>
        {hunks.map((h, hi) => [
          <tr key={`h${hi}`} className="bg-accent/5 text-fg-subtle">
            <td colSpan={4} className="px-3 py-1.5">
              {h.header}
            </td>
          </tr>,
          ...splitRows(h.lines).flatMap((row, ri) => {
            const keys = [row.left, row.right]
              .filter((l): l is DiffLine => !!l)
              .map((l) => anchor(l))
              .map((a) => `${a.side}:${a.line}`)
              .filter((k, i, all) => all.indexOf(k) === i);
            const out = [
              <tr key={`${hi}-${ri}`}>
                {cells(row.left, row.left?.o, "")}
                {cells(row.right, row.right?.n, "border-l border-line")}
              </tr>,
            ];
            for (const key of keys) {
              const [side, line] = key.split(":");
              const here = comments.filter((c) => c.side === side && c.line === Number(line));
              if (review && (here.length > 0 || formAt === key)) {
                out.push(
                  <tr key={`${hi}-${ri}-${key}`}>
                    <td colSpan={4} className="border-y border-line bg-canvas/60">
                      <InlineThread
                        comments={here}
                        review={review}
                        formOpen={formAt === key}
                        onAdd={async (body) => {
                          await review.onAdd(path, side as "old" | "new", Number(line), body);
                          setFormAt("");
                        }}
                        onClose={() => setFormAt("")}
                      />
                    </td>
                  </tr>,
                );
              }
            }
            return out;
          }),
        ])}
      </tbody>
    </table>
  );
}
