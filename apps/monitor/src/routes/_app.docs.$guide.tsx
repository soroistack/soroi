import { createFileRoute, notFound } from "@tanstack/react-router";
import { DocsGuidePage } from "~/features/docs/components/DocsGuidePage";
import { findGuide } from "~/features/docs/guides";

export const Route = createFileRoute("/_app/docs/$guide")({
  loader: async ({ context, params }) => {
    const guide = findGuide(params.guide);
    if (!guide) throw notFound();
    await context.queryClient.ensureQueryData(
      context.trpc.docs.localPackages.queryOptions(),
    );
    return { name: guide.name };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.name ?? "Guide"} · Soroi Monitor docs` }],
  }),
  component: DocsGuidePage,
});
