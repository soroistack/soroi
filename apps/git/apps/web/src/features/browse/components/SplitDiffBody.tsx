import type { DiffLine, Hunk } from "~/features/browse/browse";
import type { LineReview, ReviewComment } from "~/features/browse/review";
import { InlineThread } from "~/features/browse/components/InlineThread";
import { anchor, lineBg, marker, numBg } from "~/features/browse/diff-style";
import { splitRows } from "~/features/browse/split-rows";

interface Props {
  hunks: Hunk[];
  path: string;
  comments: ReviewComment[];
  review?: LineReview;
  formAt: string;
  setFormAt: (key: string) => void;
}

const keyOf = (l: DiffLine) => {
  const at = anchor(l);
  return `${at.side}:${at.line}`;
};

export function SplitDiffBody({
  hunks,
  path,
  comments,
  review,
  formAt,
  setFormAt,
}: Props) {
  const cells = (
    l: DiffLine | undefined,
    number: number | undefined,
    edge: string,
  ) => {
    if (!l)
      return [
        <td key="n" className={`bg-raised/30 w-12 ${edge}`} />,
        <td key="c" className="bg-raised/30" />,
      ];
    const at = anchor(l);
    const canAdd = review?.canComment && at.line > 0;
    return [
      <td
        key="n"
        className={`group/num relative w-12 px-2 text-right align-top select-none ${numBg[l.k]} ${edge}`}
      >
        {canAdd && (
          <button
            type="button"
            onClick={() => setFormAt(keyOf(l))}
            className="rounded-r-chip bg-accent text-accent-ink absolute inset-y-0 left-0 hidden w-5 cursor-pointer items-center justify-center font-sans font-semibold group-hover/num:flex focus-visible:flex"
            aria-label="Comment on this line"
          >
            +
          </button>
        )}
        {number ?? ""}
      </td>,
      <td
        key="c"
        className={`text-fg pr-3 align-top break-all whitespace-pre-wrap ${lineBg[l.k]}`}
      >
        <span className={`inline-block w-5 pl-1.5 select-none ${marker[l.k]}`}>
          {l.k === " " ? "" : l.k}
        </span>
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
              .filter((l): l is DiffLine => Boolean(l))
              .map(keyOf)
              .filter((k, i, all) => all.indexOf(k) === i);
            const out = [
              <tr key={`${hi}-${ri}`}>
                {cells(row.left, row.left?.o, "")}
                {cells(row.right, row.right?.n, "border-l border-line")}
              </tr>,
            ];
            if (!review) return out;
            for (const key of keys) {
              const [side = "new", line = "0"] = key.split(":");
              const here = comments.filter(
                (c) => c.side === side && c.line === Number(line),
              );
              if (here.length === 0 && formAt !== key) continue;
              out.push(
                <tr key={`${hi}-${ri}-${key}`}>
                  <td colSpan={4} className="border-line bg-canvas/60 border-y">
                    <InlineThread
                      comments={here}
                      review={review}
                      formOpen={formAt === key}
                      onAdd={async (body) => {
                        await review.onAdd(
                          path,
                          side === "old" ? "old" : "new",
                          Number(line),
                          body,
                        );
                        setFormAt("");
                      }}
                      onClose={() => setFormAt("")}
                    />
                  </td>
                </tr>,
              );
            }
            return out;
          }),
        ])}
      </tbody>
    </table>
  );
}
