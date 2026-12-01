import { createFileRoute } from "@tanstack/react-router";
import { LanguageEditor } from "~/features/languages/components/LanguageEditor";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/languages/$languageId")({
  loader: async ({ context, params }) => {
    const language = await notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.languages.get.queryOptions({
          languageId: params.languageId,
        }),
      ),
    );
    await context.queryClient.ensureQueryData(
      context.trpc.postTypes.list.queryOptions({
        languageId: params.languageId,
      }),
    );
    return { name: language.name };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.name ?? "Design language"} · Soroi Posts` }],
  }),
  component: LanguageEditor,
});
