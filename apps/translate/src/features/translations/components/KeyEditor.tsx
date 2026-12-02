import type {
  PendingEdits,
  ProjectView,
  SheetRowData,
} from "~/features/translations/translation-types";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { KeyComments } from "~/features/comments/components/KeyComments";
import { KeyLocations } from "~/features/locations/components/KeyLocations";
import { DeleteKeyDialog } from "~/features/translations/components/DeleteKeyDialog";
import { KeyEditorField } from "~/features/translations/components/KeyEditorField";
import { KeyHistory } from "~/features/translations/components/KeyHistory";
import { StaleNotice } from "~/features/translations/components/StaleNotice";
import { useApplyEdits } from "~/features/translations/components/use-apply-edits";
import { cellId } from "~/features/translations/translation-types";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { CopyButton } from "~/ui/CopyButton";

interface KeyEditorProps {
  project: ProjectView;
  keyName: string;
  // The key's row in the loaded sheet. Null when a filter hides it.
  row: SheetRowData | null;
  rows: SheetRowData[];
  pending: PendingEdits;
  // The branch the edits go to. Null for main.
  branch: string | null;
  onCellChange: (key: string, locale: string, value: string | null) => void;
}

const iconLink =
  "rounded-control text-fg-subtle hover:bg-raised hover:text-fg grid size-8 shrink-0 place-items-center aria-disabled:pointer-events-none aria-disabled:opacity-30";

export function KeyEditor({
  project,
  keyName,
  row,
  rows,
  pending,
  branch,
  onCellChange,
}: KeyEditorProps) {
  const trpc = useTRPC();
  // client-query: the fields render from the sheet row at once, so moving between keys never waits.
  // The server loader fills this on the first page load.
  const { data: detail } = useQuery(
    trpc.translations.key.queryOptions({
      project: project.slug,
      key: keyName,
      branch: branch ?? undefined,
    }),
  );
  const revert = useApplyEdits();
  const index = rows.findIndex((item) => item.key === keyName);
  const previous = index > 0 ? rows[index - 1] : undefined;
  const next = index >= 0 ? rows[index + 1] : undefined;
  const cells = row?.cells ?? detail?.cells;
  const exists =
    row !== null || Boolean(detail?.key) || Boolean(detail?.branchKey);
  // Added on this branch. Main gets it with the merge.
  const isNew = row?.isNew ?? Boolean(detail?.branchKey);
  const description =
    row?.description ??
    detail?.key?.description ??
    detail?.branchKey?.description ??
    "";
  const stale = branch ? {} : (row?.stale ?? detail?.stale ?? {});
  const notice =
    detail === null
      ? "This key does not exist."
      : detail && !exists
        ? "This key was deleted. Its history stays below."
        : null;

  return (
    <div className="flex flex-col">
      <div className="border-line bg-surface sticky top-0 z-10 flex items-center gap-1 border-b px-5 py-2.5">
        <h2 className="min-w-0 truncate font-mono text-sm">{keyName}</h2>
        <CopyButton value={keyName} label="key" className="shrink-0" />
        <div className="ml-auto flex items-center">
          <Link
            from="/p/$project/"
            search={(prev) => ({ ...prev, key: previous?.key })}
            replace
            resetScroll={false}
            aria-disabled={!previous}
            aria-label="Previous key"
            title="Previous key (Alt ↑)"
            className={iconLink}
          >
            <ChevronUp className="size-4" />
          </Link>
          <Link
            from="/p/$project/"
            search={(prev) => ({ ...prev, key: next?.key })}
            replace
            resetScroll={false}
            aria-disabled={!next}
            aria-label="Next key"
            title="Next key (Alt ↓)"
            className={iconLink}
          >
            <ChevronDown className="size-4" />
          </Link>
          <Link
            from="/p/$project/"
            search={(prev) => ({ ...prev, key: undefined })}
            resetScroll={false}
            aria-label="Close editor"
            className={iconLink}
          >
            <X className="size-4" />
          </Link>
        </div>
      </div>

      {notice ? (
        <p className="text-fg-muted px-5 py-6 text-sm">{notice}</p>
      ) : !cells ? null : (
        <div className="flex flex-col gap-5 px-5 py-4">
          {description ? (
            <p className="text-caption text-fg-muted">{description}</p>
          ) : null}
          {branch ? (
            <p className="text-caption border-plasma/30 bg-plasma/6 text-fg-muted flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border px-3 py-2">
              {isNew ? <Badge tone="branch">New on this branch</Badge> : null}
              <span>
                Edits go to{" "}
                <span className="text-plasma font-mono">{branch}</span>. Main
                keeps its texts until the branch is merged.
              </span>
            </p>
          ) : null}
          {project.locales.map((locale) => {
            const cell = cells[locale.code];
            return (
              <KeyEditorField
                key={locale.code}
                keyName={keyName}
                locale={locale}
                isSource={locale.code === project.sourceLocale}
                value={cell?.value ?? null}
                mainValue={cell?.mainValue ?? null}
                changed={Boolean(cell?.changed)}
                branch={branch}
                reverting={revert.isPending}
                onRevert={() =>
                  revert.mutate({
                    project: project.slug,
                    branch: branch ?? undefined,
                    message: `Reverted ${keyName} (${locale.code}) to main's text`,
                    edits: [
                      { type: "revert", key: keyName, locale: locale.code },
                    ],
                  })
                }
                pending={
                  pending.get(cellId(keyName, locale.code))?.value ?? null
                }
                previousKey={previous?.key}
                nextKey={next?.key}
                onChange={(value) => onCellChange(keyName, locale.code, value)}
                notice={
                  stale[locale.code] ? (
                    <StaleNotice
                      slug={project.slug}
                      keyName={keyName}
                      locale={locale.code}
                      since={stale[locale.code] ?? []}
                    />
                  ) : null
                }
              />
            );
          })}
        </div>
      )}

      {detail?.key ? (
        <>
          <KeyLocations
            slug={project.slug}
            keyName={keyName}
            locations={detail.locations}
          />
          <KeyComments
            slug={project.slug}
            keyName={keyName}
            comments={detail.comments}
          />
        </>
      ) : null}

      {detail !== null ? (
        <section className="border-line flex flex-col gap-2 border-t px-5 py-4">
          <h3 className="text-caption text-fg-muted font-medium">History</h3>
          {detail ? (
            <KeyHistory slug={project.slug} history={detail.history} />
          ) : (
            <p className="text-caption text-fg-subtle">Loading history…</p>
          )}
          {exists && (!branch || isNew) ? (
            <div className="pt-2">
              <DeleteKeyDialog
                slug={project.slug}
                keyName={keyName}
                branch={branch}
              />
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
