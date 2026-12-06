import { createFileRoute } from "@tanstack/react-router";
import { SharedPrototype } from "~/features/sharing/components/SharedPrototype";
import { openShareLink } from "~/features/sharing/share-guards";

export const Route = createFileRoute("/s/$token/")({
  beforeLoad: ({ params }) => openShareLink({ data: { token: params.token } }),
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(
      context.trpc.prototypes.shared.queryOptions({ token: params.token }),
    ),
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.title ?? "Prototype"} · Soroi Design` },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: SharedRoute,
});

function SharedRoute() {
  const { token } = Route.useParams();
  return <SharedPrototype token={token} />;
}
