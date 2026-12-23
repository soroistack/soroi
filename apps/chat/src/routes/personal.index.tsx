import { createFileRoute } from "@tanstack/react-router";
import { PersonalHome } from "~/features/personal/components/PersonalHome";

export const Route = createFileRoute("/personal/")({
  loader: ({ context: { queryClient, trpc } }) =>
    Promise.all([
      queryClient.ensureQueryData(trpc.personal.requests.list.queryOptions()),
      queryClient.ensureQueryData(trpc.personal.link.mine.queryOptions()),
      queryClient.ensureQueryData(trpc.personal.blocks.list.queryOptions()),
    ]).then(() => undefined),
  head: () => ({ meta: [{ title: "Personal chats · Soroi Chat" }] }),
  component: PersonalHome,
});
