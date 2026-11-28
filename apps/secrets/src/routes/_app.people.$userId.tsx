import { createFileRoute } from "@tanstack/react-router";
import { PersonPage } from "~/features/people/components/PersonPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/people/$userId")({
  loader: async ({ context, params }) => {
    const [person] = await notFoundOnMissing(
      Promise.all([
        context.queryClient.ensureQueryData(
          context.trpc.people.get.queryOptions({ userId: params.userId }),
        ),
        context.queryClient.ensureQueryData(
          context.trpc.activity.list.queryOptions({ userId: params.userId }),
        ),
      ]),
    );
    return { name: person.user.name ?? person.user.email };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.name ?? "Person"} · Soroi Secrets` }],
  }),
  component: PersonPage,
});
