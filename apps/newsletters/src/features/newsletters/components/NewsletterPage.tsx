import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { EditorPage } from "~/features/newsletters/components/EditorPage";
import { ResultsPage } from "~/features/newsletters/components/ResultsPage";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/newsletters/$newsletterId");

export function NewsletterPage() {
  const trpc = useTRPC();
  const { newsletterId } = route.useParams();
  const { data: newsletter } = useSuspenseQuery({
    ...trpc.newsletters.get.queryOptions({ id: newsletterId }),
    refetchInterval: ({ state: { data } }) =>
      data && (data.status !== "sent" || data.results.underway) ? 3_000 : false,
  });
  return newsletter.status === "draft" ? (
    <EditorPage key={newsletter.id} newsletter={newsletter} />
  ) : (
    <ResultsPage key={newsletter.id} newsletter={newsletter} />
  );
}
