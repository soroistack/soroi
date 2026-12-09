import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { AUDIT_EVENT_TYPES, AUDIT_SUBJECT_TYPES } from "~/features/audit/audit";
import { AUDIT_PAGE_SIZE } from "~/features/audit/components/audit-display";
import { AuditTimeline } from "~/features/audit/components/AuditTimeline";
import { pageTitle } from "~/features/i18n/page-title";

export const Route = createFileRoute("/_app/audit")({
  head: () => ({
    meta: [{ title: pageTitle("pageTitles.audit") }],
  }),
  validateSearch: z.object({
    type: z.enum(AUDIT_EVENT_TYPES).optional().catch(undefined),
    subjectType: z.enum(AUDIT_SUBJECT_TYPES).optional().catch(undefined),
    subjectId: z.string().min(1).max(200).optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    await Promise.all([
      context.queryClient.ensureInfiniteQueryData(
        context.trpc.audit.list.infiniteQueryOptions(
          { ...deps, limit: AUDIT_PAGE_SIZE },
          { getNextPageParam: (page) => page.nextCursor },
        ),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.mcp.agentNames.queryOptions(),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  const filter = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col px-4 py-10 sm:px-8">
      <AuditTimeline
        filter={filter}
        onFilterChange={(next) =>
          void navigate({ search: next, replace: true })
        }
      />
    </main>
  );
}
