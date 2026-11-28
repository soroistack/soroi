import type { KeyboardEvent } from "react";
import type { SheetSearch } from "~/features/translations/sheet-search";
import type {
  PendingEdits,
  ProjectView,
  SheetData,
} from "~/features/translations/translation-types";
import { Link, useNavigate } from "@tanstack/react-router";
import { SheetGridRow } from "~/features/translations/components/SheetGridRow";
import { rowDomId } from "~/features/translations/translation-types";
import { SHEET_PAGE_SIZE } from "~/features/translations/translations";

interface SheetGridProps {
  project: ProjectView;
  sheet: SheetData;
  search: SheetSearch;
  pending: PendingEdits;
}

export function SheetGrid({ project, sheet, search, pending }: SheetGridProps) {
  const navigate = useNavigate({ from: "/p/$project/" });
  const pendingKeys = new Set([...pending.values()].map((edit) => edit.key));

  function select(key: string) {
    void navigate({
      search: (prev) => ({ ...prev, key }),
      replace: true,
      resetScroll: false,
    }).then(() =>
      document
        .getElementById(rowDomId(key))
        ?.scrollIntoView({ block: "nearest" }),
    );
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    const index = sheet.rows.findIndex((row) => row.key === search.key);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = sheet.rows[index === -1 ? 0 : index + step];
      if (next) select(next.key);
    }
    if (event.key === "Enter" && search.key) {
      event.preventDefault();
      document
        .querySelector<HTMLTextAreaElement>("[data-editor-field]")
        ?.focus();
    }
  }

  if (sheet.rows.length === 0) {
    return (
      <div className="flex min-w-0 flex-1 flex-col items-start gap-2 px-4 py-12 sm:px-8">
        <p className="font-medium">
          {project.stats.keys === 0 ? "No keys yet" : "Nothing matches"}
        </p>
        <p className="text-fg-muted max-w-prose text-sm">
          {project.stats.keys === 0
            ? "Add a key here, push your existing language files with the translate CLI, or let an agent add texts over MCP."
            : "Try another search or filter."}
        </p>
      </div>
    );
  }

  return (
    <div
      tabIndex={0}
      onKeyDown={onKeyDown}
      aria-label="Keys. Use the up and down arrows to move, Enter to edit."
      className="min-w-0 flex-1 overflow-auto focus-visible:outline-none"
    >
      <table
        className="w-full table-fixed border-separate border-spacing-0 text-sm"
        style={{ minWidth: `${16 + project.locales.length * 14}rem` }}
      >
        <colgroup>
          <col className="w-64" />
          {project.locales.map((locale) => (
            <col key={locale.code} />
          ))}
        </colgroup>
        <thead>
          <tr className="text-caption text-fg-subtle text-left">
            <th className="bg-canvas border-line sticky top-0 left-0 z-20 border-b px-4 py-2 font-medium sm:pl-8">
              Key
            </th>
            {project.locales.map((locale) => (
              <th
                key={locale.code}
                className="bg-canvas border-line sticky top-0 z-10 border-b px-3 py-2 font-medium"
              >
                <span className="text-fg-muted font-mono uppercase">
                  {locale.code}
                </span>{" "}
                {locale.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sheet.rows.map((row) => (
            <SheetGridRow
              key={row.id}
              id={rowDomId(row.key)}
              row={row}
              locales={project.locales}
              pending={pending}
              hasPending={pendingKeys.has(row.key)}
              selected={search.key === row.key}
              onSelect={() => select(row.key)}
            />
          ))}
        </tbody>
      </table>
      {sheet.matching > sheet.rows.length ? (
        <div className="px-4 py-4 sm:px-8">
          <Link
            from="/p/$project/"
            search={(prev) => ({
              ...prev,
              limit: (prev.limit ?? SHEET_PAGE_SIZE) + SHEET_PAGE_SIZE,
            })}
            resetScroll={false}
            className="text-accent text-sm hover:underline"
          >
            Show more ({sheet.matching - sheet.rows.length} left)
          </Link>
        </div>
      ) : null}
    </div>
  );
}
