import { createFileRoute } from "@tanstack/react-router";
import { LanguagesPage } from "~/features/languages/components/LanguagesPage";

export const Route = createFileRoute("/_app/languages/")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.languages.list.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "Design languages · Soroi Marketing" }] }),
  component: LanguagesPage,
});
