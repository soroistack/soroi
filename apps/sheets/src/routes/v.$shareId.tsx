import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { SharedSheet } from "~/features/shares/components/SharedSheet";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/v/$shareId")({
  validateSearch: z.object({
    tab: z.number().int().min(0).max(100).optional().catch(undefined),
  }),
  loader: ({ context, params }) =>
    notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.workbooks.shared.queryOptions({
          shareId: params.shareId,
        }),
      ),
    ),
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData
          ? `${loaderData.title} · Soroi Sheets`
          : "Soroi Sheets",
      },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: SharedSheet,
});
