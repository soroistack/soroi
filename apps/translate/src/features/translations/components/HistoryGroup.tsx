import type { HistoryRow } from "~/features/translations/translation-types";
import { ChangeByline } from "~/features/translations/components/ChangeByline";
import { RevisionLine } from "~/features/translations/components/RevisionLine";

export function HistoryGroup({
  slug,
  rows,
}: {
  slug: string;
  rows: HistoryRow[];
}) {
  const first = rows[0];
  if (!first) return null;
  return (
    <li className="border-line relative flex flex-col gap-1.5 border-l py-3 pl-4">
      <span
        className="bg-line-strong absolute top-4.5 -left-1 size-2 rounded-full"
        aria-hidden
      />
      <p className="text-fg text-sm">{first.message}</p>
      <ChangeByline
        number={first.changeNumber}
        slug={slug}
        authorName={first.authorName}
        source={first.source}
        tokenName={first.tokenName}
        branch={first.branch}
        mergedBranch={first.mergedBranch}
        createdAt={first.createdAt}
      />
      <ul className="flex flex-col gap-1.5">
        {rows.map((row) => (
          <RevisionLine key={row.id} revision={row} />
        ))}
      </ul>
    </li>
  );
}
