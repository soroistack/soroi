import type { DraftRow } from "~/features/translations/translation-types";
import { X } from "lucide-react";
import { PublishDraftsDialog } from "~/features/translations/components/PublishDraftsDialog";
import { TextDiff } from "~/features/translations/components/TextDiff";
import { useApplyEdits } from "~/features/translations/components/use-apply-edits";
import { Badge } from "~/ui/Badge";

export function DraftGroup({
  slug,
  group,
  rows,
}: {
  slug: string;
  group: string;
  rows: DraftRow[];
}) {
  const apply = useApplyEdits();
  return (
    <section className="rounded-panel border-plasma/25 bg-surface flex flex-col border">
      <header className="border-line flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
        <div className="flex items-center gap-2">
          <h2 className="font-medium">{group || "Drafts"}</h2>
          <Badge tone="draft">{rows.length}</Badge>
        </div>
        <PublishDraftsDialog slug={slug} group={group} count={rows.length} />
      </header>
      <ul className="divide-line flex flex-col divide-y">
        {rows.map((row) => (
          <li
            key={`${row.key}-${row.locale}`}
            className="flex items-start gap-4 px-5 py-3"
          >
            <div className="flex w-56 shrink-0 flex-col gap-1">
              <span className="text-caption font-mono break-all">
                {row.key}
              </span>
              <Badge mono className="self-start uppercase">
                {row.locale}
              </Badge>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
              <TextDiff before={row.value} after={row.draftValue} />
              {row.updatedBy ? (
                <span className="text-2xs text-fg-subtle">
                  by {row.updatedBy}
                </span>
              ) : null}
            </div>
            <button
              type="button"
              aria-label={`Discard the ${row.locale} draft of ${row.key}`}
              title="Discard draft"
              disabled={apply.isPending}
              onClick={() =>
                apply.mutate({
                  project: slug,
                  message: `Discarded the ${row.locale} draft of ${row.key}`,
                  edits: [
                    { type: "discardDraft", key: row.key, locale: row.locale },
                  ],
                })
              }
              className="rounded-control text-fg-subtle hover:bg-raised hover:text-danger grid size-8 shrink-0 cursor-pointer place-items-center"
            >
              <X className="size-4" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
