import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { SheetEditor } from "~/features/grid/components/SheetEditor";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/s/$workbookId")({
  validateSearch: z.object({ tab: z.uuid().optional().catch(undefined) }),
  loader: async ({ context, params }) => {
    const book = await notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.workbooks.get.queryOptions({
          workbookId: params.workbookId,
        }),
      ),
    );
    return { title: book.title };
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData
          ? `${loaderData.title} · Soroi Sheets`
          : "Soroi Sheets",
      },
    ],
  }),
  component: SheetEditor,
});
