import type { EditMode } from "~/features/translations/translation-types";
import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { KeyEditor } from "~/features/translations/components/KeyEditor";
import { KeyEditorEmpty } from "~/features/translations/components/KeyEditorEmpty";
import { SaveFooter } from "~/features/translations/components/SaveFooter";
import { SheetGrid } from "~/features/translations/components/SheetGrid";
import { SheetToolbar } from "~/features/translations/components/SheetToolbar";
import { cellId } from "~/features/translations/translation-types";
import { useTRPC } from "~/platform/trpc-client";
import { cn } from "~/ui/class-names";

const route = getRouteApi("/_app/p/$project/");

export function SheetPage() {
  const trpc = useTRPC();
  const { project: slug } = route.useParams();
  const search = route.useSearch();
  const { data: project } = useSuspenseQuery(
    trpc.projects.get.queryOptions({ project: slug }),
  );
  const { data: sheet } = useSuspenseQuery(
    trpc.translations.sheet.queryOptions({
      project: slug,
      q: search.q,
      missing: search.missing,
      drafts: search.drafts,
      stale: search.stale,
      limit: search.limit,
    }),
  );
  const [pending, setPending] = useState<
    Map<string, { key: string; locale: string; value: string }>
  >(new Map());
  const [mode, setMode] = useState<EditMode>("live");
  const [message, setMessage] = useState("");

  function setCell(key: string, locale: string, value: string | null) {
    setPending((current) => {
      const next = new Map(current);
      if (value === null) next.delete(cellId(key, locale));
      else next.set(cellId(key, locale), { key, locale, value });
      return next;
    });
  }

  const selectedRow = sheet.rows.find((row) => row.key === search.key) ?? null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SheetToolbar
        project={project}
        search={search}
        matching={sheet.matching}
      />
      <div className="relative flex min-h-0 flex-1">
        <SheetGrid
          project={project}
          sheet={sheet}
          search={search}
          pending={pending}
        />
        <aside
          className={cn(
            "border-line bg-surface absolute inset-0 z-20 flex min-h-0 flex-col lg:static lg:z-auto lg:w-md lg:shrink-0 lg:border-l",
            !search.key && pending.size === 0 && "hidden lg:flex",
          )}
        >
          <div className="min-h-0 flex-1 overflow-y-auto">
            {search.key ? (
              <KeyEditor
                key={search.key}
                project={project}
                keyName={search.key}
                row={selectedRow}
                rows={sheet.rows}
                pending={pending}
                mode={mode}
                onModeChange={setMode}
                onCellChange={setCell}
              />
            ) : (
              <KeyEditorEmpty />
            )}
          </div>
          {pending.size > 0 ? (
            <SaveFooter
              slug={slug}
              mode={mode}
              pending={pending}
              message={message}
              onMessageChange={setMessage}
              onDiscard={() => setPending(new Map())}
              onSaved={() => setPending(new Map())}
            />
          ) : null}
        </aside>
      </div>
    </div>
  );
}
