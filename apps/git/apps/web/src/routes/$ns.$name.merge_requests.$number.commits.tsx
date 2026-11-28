import { createFileRoute } from "@tanstack/react-router";
import { MrPage } from "~/features/merge-requests/components/MrPage";
import { loadMrPage } from "~/features/merge-requests/load-mr-page";

export const Route = createFileRoute(
  "/$ns/$name/merge_requests/$number/commits",
)({
  loader: ({ context, params }) => loadMrPage(context, params, "commits"),
  head: ({ loaderData }) => ({
    meta: loaderData ? [{ title: loaderData.title }] : [],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const params = Route.useParams();
  return (
    <MrPage
      ns={params.ns}
      name={params.name}
      number={Number(params.number)}
      tab="commits"
    />
  );
}
