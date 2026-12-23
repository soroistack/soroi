import { useSuspenseQuery } from "@tanstack/react-query";
import { PrivateCollection } from "~/features/private/components/PrivateCollection";
import { PrivateSetup } from "~/features/private/components/PrivateSetup";
import { PrivateUnlock } from "~/features/private/components/PrivateUnlock";
import { useTRPC } from "~/platform/trpc-client";

export function PrivatePage() {
  const trpc = useTRPC();
  const { data: status } = useSuspenseQuery(trpc.private.status.queryOptions());
  if (!status.hasPassword) return <PrivateSetup />;
  if (!status.unlocked) return <PrivateUnlock />;
  return <PrivateCollection />;
}
