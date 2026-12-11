import { createFileRoute } from "@tanstack/react-router";
import { SignPage } from "~/features/signing/components/SignPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/s/$token")({
  loader: async ({ context, params }) => {
    const view = await notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.signing.view.queryOptions({ token: params.token }),
      ),
    );
    return { title: view.document.title };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.title ?? "Sign"} · Soroi Sign` },
      // The link is a secret: keep it out of search engines and referrers.
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: SignPage,
});
