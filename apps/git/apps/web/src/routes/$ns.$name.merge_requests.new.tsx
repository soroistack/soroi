import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { requireViewer } from "~/features/accounts/session";
import { NewMrPage } from "~/features/merge-requests/components/NewMrPage";
import { orNotFound } from "~/platform/not-found";

// People with write access only. Everyone else gets a 404, logged-out visitors the login page.
export const Route = createFileRoute("/$ns/$name/merge_requests/new")({
  validateSearch: z.object({
    source: z.string().optional().catch(undefined),
    target: z.string().optional().catch(undefined),
  }),
  beforeLoad: ({ location }) =>
    requireViewer({ data: { next: location.href } }),
  loaderDeps: ({ search }) => ({
    source: search.source ?? "",
    target: search.target ?? "",
  }),
  loader: async ({ context, params, deps }) => {
    await orNotFound(
      context.queryClient.ensureQueryData(
        context.trpc.mergeRequests.draft.queryOptions({
          ns: params.ns,
          name: params.name,
          ...deps,
        }),
      ),
    );
  },
  head: () => ({ meta: [{ title: "New merge request" }] }),
  component: RouteComponent,
});

function RouteComponent() {
  const params = Route.useParams();
  const search = Route.useSearch();
  return (
    <NewMrPage
      ns={params.ns}
      name={params.name}
      source={search.source ?? ""}
      target={search.target ?? ""}
    />
  );
}
