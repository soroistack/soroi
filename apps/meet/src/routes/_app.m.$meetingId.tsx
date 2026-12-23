import { createFileRoute, notFound } from "@tanstack/react-router";
import { z } from "zod/v4";
import { MeetingNotesPage } from "~/features/notes/components/MeetingNotesPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/m/$meetingId")({
  loader: ({ context, params }) => {
    if (!z.uuid().safeParse(params.meetingId).success) throw notFound();
    return notFoundOnMissing(
      context.queryClient.fetchQuery({
        ...context.trpc.notes.ofMeeting.queryOptions({
          meetingId: params.meetingId,
        }),
        staleTime: 0,
      }),
    );
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.title ?? "Meeting"} notes · Soroi Meet` }],
  }),
  component: MeetingNotesPage,
});
