import { createFileRoute } from "@tanstack/react-router";
import { SharePage } from "~/features/shares/components/SharePage";

export const Route = createFileRoute("/s/$shareId")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(
      context.trpc.shares.meta.queryOptions({ shareId: params.shareId }),
    ),
  head: () => ({
    meta: [
      { title: "A shared secret · Soroi Secrets" },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: SharePage,
});
