import { createFileRoute } from "@tanstack/react-router";
import { QuestionThread } from "~/features/questions/components/QuestionThread";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/questions/$questionId")({
  loader: async ({ context, params }) => {
    await notFoundOnMissing(
      // Fetched on each visit: reading the thread on the server is what clears its notice.
      context.queryClient.fetchQuery({
        ...context.trpc.questions.get.queryOptions({
          questionId: params.questionId,
        }),
        staleTime: 0,
      }),
    );
    // Opening the thread cleared its notice, so the count in the header changes.
    await context.queryClient.refetchQueries({
      queryKey: context.trpc.questions.unread.queryKey(),
    });
  },
  head: () => ({ meta: [{ title: "Question · Soroi Time" }] }),
  component: RouteComponent,
});

function RouteComponent() {
  const { questionId } = Route.useParams();
  return <QuestionThread questionId={questionId} />;
}
