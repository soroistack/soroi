import { createFileRoute } from "@tanstack/react-router";
import { SocialPage } from "~/features/social/components/SocialPage";

export const Route = createFileRoute("/_app/social")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.social.waiting.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.social.outgoing.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.social.runs.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.social.decided.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.social.worker.queryOptions(),
      ),
    ]),
  head: () => ({ meta: [{ title: "Social · Soroi Posts" }] }),
  component: SocialPage,
});
