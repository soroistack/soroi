import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { DatabaseDetail } from "~/features/databases/components/DatabaseDetail";
import { DATABASE_TABS } from "~/features/databases/database-tabs";
import { pageTitle } from "~/features/i18n/page-title";

export const Route = createFileRoute("/_app/databases/$databaseId")({
  head: () => ({ meta: [{ title: pageTitle("pageTitles.database") }] }),
  // The plan whose progress the page shows, e.g. right after create, and the open tab.
  validateSearch: z.object({
    plan: z.uuid().optional().catch(undefined),
    tab: z.enum(DATABASE_TABS).optional().catch(undefined),
  }),
  loader: async ({ context, params }) => {
    const input = { id: params.databaseId };
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.databases.get.queryOptions(input),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.databases.connectionInfo.queryOptions(input),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.databases.pendingReveals.queryOptions(input),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.databases.backups.queryOptions(input),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.databases.testRestores.queryOptions(input),
      ),
      // The restore dialog suggests a free name.
      context.queryClient.ensureQueryData(
        context.trpc.databases.list.queryOptions(),
      ),
      // Sizes and prices for the Settings tab. They come from Hetzner and may be unavailable.
      context.queryClient
        .ensureQueryData(context.trpc.databases.options.queryOptions())
        .catch(() => undefined),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { databaseId } = Route.useParams();
  const { plan, tab } = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <DatabaseDetail
        databaseId={databaseId}
        planId={plan ?? null}
        tab={tab ?? "connect"}
        onPlanChange={(next) =>
          void navigate({
            search: (prev) => ({ ...prev, plan: next ?? undefined }),
            replace: true,
          })
        }
        onTabChange={(next) =>
          void navigate({
            search: (prev) => ({ ...prev, tab: next }),
            replace: true,
          })
        }
      />
    </main>
  );
}
