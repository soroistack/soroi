import { createFileRoute, notFound } from "@tanstack/react-router";
import { CODE_PATTERN } from "~/features/meetings/code";
import { RoomPage } from "~/features/room/components/RoomPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

// Public: members, people with another account and guests all open the same link.
export const Route = createFileRoute("/$code")({
  loader: ({ context, params }) => {
    if (!CODE_PATTERN.test(params.code)) throw notFound();
    return notFoundOnMissing(
      context.queryClient.fetchQuery({
        ...context.trpc.room.lookup.queryOptions({ code: params.code }),
        staleTime: 0,
      }),
    );
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.title ?? "Meeting"} · Soroi Meet` },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: RoomPage,
});
