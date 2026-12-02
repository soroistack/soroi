import type { ChangeSummary } from "~/features/translations/translation-types";
import { Link } from "@tanstack/react-router";
import { ChangeByline } from "~/features/translations/components/ChangeByline";

function count(total: number | undefined, word: string, suffix = "") {
  if (!total) return null;
  return `${total} ${word}${total === 1 ? "" : "s"}${suffix}`;
}

function countsText(kinds: ChangeSummary["kinds"]) {
  const parts = [
    count(kinds.key_created, "key", " added"),
    count(kinds.value, "text"),
    count(kinds.draft, "draft"),
    count(kinds.draft_published, "draft", " published"),
    count(kinds.description, "note"),
    count(kinds.confirmed, "text", " checked"),
    count(kinds.reverted, "text", " back to main"),
    count(kinds.key_deleted, "key", " deleted"),
  ];
  return parts.filter(Boolean).join(" · ");
}

export function ChangeListItem({
  slug,
  change,
  hideSource,
}: {
  slug: string;
  change: ChangeSummary;
  hideSource?: boolean;
}) {
  return (
    <li className="flex flex-col gap-1.5 px-5 py-4">
      <Link
        to="/p/$project/changes/$number"
        params={{ project: slug, number: String(change.number) }}
        className="text-fg hover:text-accent font-medium"
      >
        {change.message}
      </Link>
      <ChangeByline
        number={change.number}
        slug={slug}
        authorName={change.authorName}
        source={change.source}
        tokenName={change.tokenName}
        branch={change.branch}
        mergedBranch={change.mergedBranch}
        createdAt={change.createdAt}
        hideSource={hideSource}
      />
      <p className="text-caption text-fg-muted">
        {countsText(change.kinds)}
        {change.keys.length > 0 ? (
          <span className="text-fg-subtle font-mono">
            {" "}
            · {change.keys.join(", ")}
          </span>
        ) : null}
      </p>
    </li>
  );
}
