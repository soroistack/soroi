import { createFileRoute } from "@tanstack/react-router";
import { PublicLayout } from "~/features/publishing/components/PublicLayout";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

// The public docs of an API. No login. Everything on these pages comes from `trpc.public`.
export const Route = createFileRoute("/$slug")({
  loader: async ({ context, params }) => {
    await notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.public.site.queryOptions({ slug: params.slug }),
      ),
    );
  },
  component: PublicLayout,
});
