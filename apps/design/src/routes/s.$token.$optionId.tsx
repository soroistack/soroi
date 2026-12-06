import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { VIEWPORTS } from "~/features/prototypes/prototypes";
import { SharedOptionView } from "~/features/sharing/components/SharedOptionView";

export const Route = createFileRoute("/s/$token/$optionId")({
  validateSearch: z.object({
    w: z
      .enum(VIEWPORTS.map((item) => item.id))
      .optional()
      .catch(undefined),
  }),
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
  component: SharedOptionRoute,
});

function SharedOptionRoute() {
  const { token, optionId } = Route.useParams();
  const { w } = Route.useSearch();
  return (
    <SharedOptionView
      token={token}
      optionId={optionId}
      viewport={w ?? "desktop"}
    />
  );
}
