import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { VulnerabilitiesPage } from "~/features/vulnerabilities/components/VulnerabilitiesPage";
import { pageTitle } from "~/features/i18n/page-title";

export const Route = createFileRoute("/_app/vulnerabilities")({
  // The open patch lives in the URL, so its panel renders on the server and Telegram links open it.
  validateSearch: z.object({
    patch: z.string().max(100).optional().catch(undefined),
  }),
  head: () => ({
    meta: [{ title: pageTitle("pageTitles.vulnerabilities") }],
  }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.vulnerabilities.page.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.patching.cardFixes.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.patching.overview.queryOptions(),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { patch } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <VulnerabilitiesPage
        openId={patch}
        onOpen={(id) =>
          void navigate({ search: id ? { patch: id } : {}, resetScroll: false })
        }
      />
    </main>
  );
}
