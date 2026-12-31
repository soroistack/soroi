import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/mail/")({
  loader: async ({ context: { queryClient, trpc } }) => {
    const [first] = await queryClient.ensureQueryData(
      trpc.mailbox.list.queryOptions(),
    );
    throw redirect({ to: "/mail/$box", params: { box: String(first!.box) } });
  },
});
