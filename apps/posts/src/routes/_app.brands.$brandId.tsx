import { createFileRoute } from "@tanstack/react-router";
import { BrandPage } from "~/features/social/components/BrandPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/brands/$brandId")({
  loader: async ({ context, params }) => {
    const brand = await notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.social.brand.queryOptions({ brandId: params.brandId }),
      ),
    );
    return { name: brand.name };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.name ?? "Brand"} · Soroi Posts` }],
  }),
  component: BrandPage,
});
