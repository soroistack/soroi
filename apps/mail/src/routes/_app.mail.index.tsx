import { createFileRoute, redirect } from "@tanstack/react-router";
import { addressTabs } from "~/features/mailbox/address-tabs";
import { boxName } from "~/features/mailbox/box-name";

export const Route = createFileRoute("/_app/mail/")({
  loader: async ({ context: { queryClient, trpc } }) => {
    const [first] = addressTabs(
      await queryClient.ensureQueryData(trpc.mailbox.list.queryOptions()),
    );
    throw redirect({ to: "/mail/$box", params: { box: boxName(first!.box) } });
  },
});
