import { createFileRoute, notFound } from "@tanstack/react-router";
import { JobPage } from "~/features/pipelines/components/JobPage";
import { orNotFound } from "~/platform/not-found";

export const Route = createFileRoute("/$ns/$name/jobs/$id")({
  loader: async ({ context, params }) => {
    if (!/^\d+$/.test(params.id)) throw notFound();
    const data = await orNotFound(
      context.queryClient.ensureQueryData(
        context.trpc.pipelines.job.queryOptions({
          ns: params.ns,
          name: params.name,
          id: Number(params.id),
        }),
      ),
    );
    return { title: `${data.job.name} · Pipeline #${data.pipeline.id}` };
  },
  head: ({ loaderData }) => ({
    meta: loaderData ? [{ title: loaderData.title }] : [],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const params = Route.useParams();
  return <JobPage ns={params.ns} name={params.name} id={Number(params.id)} />;
}
