import { createFileRoute } from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { SheetPage } from "~/features/translations/components/SheetPage";
import { sheetSearchSchema } from "~/features/translations/sheet-search";

// The server renders the open key's history into the first page. In the browser, picking a key
// must not wait for it: the fields come from the sheet row and the history fills in.
const loadKeyDetail = createIsomorphicFn()
  .server((load: () => Promise<unknown>) => load())
  .client((load: () => Promise<unknown>) => {
    void load().catch(() => undefined);
  });

export const Route = createFileRoute("/_app/p/$project/")({
  validateSearch: sheetSearchSchema,
  loaderDeps: ({ search }) => ({
    q: search.q,
    missing: search.missing,
    changed: search.changed,
    stale: search.stale,
    branch: search.branch,
    key: search.key,
    limit: search.limit,
  }),
  loader: async ({ context, params, deps }) => {
    const { queryClient, trpc } = context;
    const key = deps.key;
    await Promise.all([
      queryClient.ensureQueryData(
        trpc.translations.sheet.queryOptions({
          project: params.project,
          q: deps.q,
          missing: deps.missing,
          changed: deps.changed,
          stale: deps.stale,
          branch: deps.branch,
          limit: deps.limit,
        }),
      ),
      queryClient.ensureQueryData(
        trpc.branches.list.queryOptions({ project: params.project }),
      ),
      key
        ? loadKeyDetail(() =>
            queryClient.ensureQueryData(
              trpc.translations.key.queryOptions({
                project: params.project,
                key,
                branch: deps.branch,
              }),
            ),
          )
        : null,
    ]);
  },
  component: SheetPage,
});
