import { useSuspenseQuery } from "@tanstack/react-query";
import { addressMark } from "~/features/mailbox/address-tabs";
import { ALL_BOXES } from "~/features/mailbox/box-name";
import { useBox } from "~/features/mailbox/components/use-box";
import { useTRPC } from "~/platform/trpc-client";

export function AddressMark({ box }: { box: number }) {
  const trpc = useTRPC();
  const open = useBox();
  const { data: boxes } = useSuspenseQuery(trpc.mailbox.list.queryOptions());
  const own = boxes.find((item) => item.box === box);
  if (open !== ALL_BOXES || !own) return null;
  return (
    <span
      title={own.address}
      className="text-fg-subtle text-caption shrink-0 truncate md:w-24"
    >
      {addressMark(
        own.address,
        boxes.map((item) => item.address),
      )}
    </span>
  );
}
