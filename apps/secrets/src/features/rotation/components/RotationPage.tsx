import { useSuspenseQuery } from "@tanstack/react-query";
import { RotationList } from "~/features/access/components/RotationList";
import { useTRPC } from "~/platform/trpc-client";
import { PageHeader } from "~/ui/PageHeader";

export function RotationPage() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.rotation.queue.queryOptions());
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-8 sm:px-8">
      <PageHeader
        title="Rotation"
        description="Secrets that people who lost access could still know. Change the value where it is issued, then save it here. The row clears itself."
      />
      <RotationList
        items={data.items}
        now={data.now}
        emptyText="Nothing to rotate. Every secret changed after the last revoke."
      />
    </main>
  );
}
