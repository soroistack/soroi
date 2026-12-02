import type { ChangeDetail } from "~/features/translations/translation-types";
import { TextDiff } from "~/features/translations/components/TextDiff";
import { Badge } from "~/ui/Badge";

type Revision = Pick<
  ChangeDetail["revisions"][number],
  "kind" | "locale" | "before" | "after" | "draftGroup"
>;

function label(revision: Revision) {
  switch (revision.kind) {
    case "value":
      return revision.after === null
        ? "Cleared"
        : revision.before === null
          ? "Added"
          : "Changed";
    case "draft":
      return revision.after === null
        ? "Draft removed"
        : `Draft · ${revision.draftGroup ?? ""}`;
    case "draft_published":
      return "Draft published";
    case "key_created":
      return "Key added";
    case "key_deleted":
      return "Key deleted";
    case "description":
      return "Note changed";
    case "confirmed":
      return "Checked, still matches";
    case "reverted":
      return "Back to main's text";
  }
}

function deletedValues(before: string | null) {
  if (!before) return "";
  try {
    const values = JSON.parse(before) as Record<string, string | null>;
    return Object.entries(values)
      .filter(([, value]) => value !== null)
      .map(([locale, value]) => `${locale}: ${value}`)
      .join(" · ");
  } catch {
    return before;
  }
}

export function RevisionLine({ revision }: { revision: Revision }) {
  const isDraft = revision.kind === "draft" || revision.kind === "reverted";
  return (
    <li className="flex flex-col gap-0.5 text-sm">
      <span className="text-2xs text-fg-subtle flex items-center gap-1.5">
        {revision.locale ? (
          <Badge mono className="uppercase">
            {revision.locale}
          </Badge>
        ) : null}
        <span className={isDraft ? "text-plasma" : undefined}>
          {label(revision)}
        </span>
      </span>
      {revision.kind === "key_deleted" ? (
        <span className="text-caption text-fg-muted line-through">
          {deletedValues(revision.before)}
        </span>
      ) : revision.kind === "key_created" || revision.kind === "confirmed" ? (
        revision.after ? (
          <span className="text-caption text-fg-muted">{revision.after}</span>
        ) : null
      ) : (
        <TextDiff before={revision.before} after={revision.after} />
      )}
    </li>
  );
}
