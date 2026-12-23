import { createFileRoute } from "@tanstack/react-router";
import { SharedScreenPage } from "~/features/board/components/SharedScreenPage";

export const Route = createFileRoute("/s/$token/$optionId")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(
      context.trpc.prototypes.shared.queryOptions({ token: params.token }),
    ),
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.title ?? "Board"} · Soroi Design` },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: SharedOptionRoute,
});

function SharedOptionRoute() {
  const { token, optionId } = Route.useParams();
  return <SharedScreenPage token={token} screenId={optionId} />;
}
