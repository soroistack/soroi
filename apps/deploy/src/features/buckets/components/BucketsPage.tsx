import { useSuspenseQuery } from "@tanstack/react-query";
import { BucketList } from "~/features/buckets/components/BucketList";
import { BucketsNotAvailable } from "~/features/buckets/components/BucketsNotAvailable";
import { useTRPC } from "~/platform/trpc-client";

export function BucketsPage() {
  const trpc = useTRPC();
  const { data: access } = useSuspenseQuery(trpc.buckets.access.queryOptions());
  return access.allowed ? <BucketList /> : <BucketsNotAvailable />;
}
