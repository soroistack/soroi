import { createFileRoute } from "@tanstack/react-router";
import { TRPCClientError } from "@trpc/client";
import { z } from "zod/v4";
import { JoinPage } from "~/features/personal/components/JoinPage";

const search = z.object({ code: z.string().catch("") });

export const Route = createFileRoute("/personal/join")({
  validateSearch: search,
  loaderDeps: ({ search }) => ({ code: search.code }),
  loader: async ({ context: { queryClient, trpc }, deps }) => {
    try {
      const person = await queryClient.fetchQuery(
        trpc.personal.link.read.queryOptions({ code: deps.code }),
      );
      return { person, problem: null };
    } catch (error) {
      if (!(error instanceof TRPCClientError)) throw error;
      return {
        person: null,
        problem: "It ran out or was turned off. Ask for a new one.",
      };
    }
  },
  head: () => ({
    meta: [
      { title: "Invite · Soroi Chat" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const { code } = Route.useSearch();
  const { person, problem } = Route.useLoaderData();
  return <JoinPage code={code} person={person} problem={problem} />;
}
