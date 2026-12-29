import { PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { DecidedItem } from "~/features/social/components/DecidedItem";
import { OutgoingItem } from "~/features/social/components/OutgoingItem";
import { RunRow } from "~/features/social/components/RunRow";
import { WaitingItem } from "~/features/social/components/WaitingItem";
import { WorkerRow } from "~/features/social/components/WorkerRow";
import { useTRPC } from "~/platform/trpc-client";

const RUNNING_POLL_MS = 3_000;
const IDLE_POLL_MS = 30_000;

export function SocialPage() {
  const trpc = useTRPC();
  const { data: runs } = useSuspenseQuery({
    ...trpc.social.runs.queryOptions(),
    refetchInterval: (query) =>
      query.state.data?.some((run) => run.state === "running")
        ? RUNNING_POLL_MS
        : IDLE_POLL_MS,
  });
  const running = runs.some((run) => run.state === "running");
  const { data: waiting } = useSuspenseQuery({
    ...trpc.social.waiting.queryOptions(),
    refetchInterval: running ? RUNNING_POLL_MS : IDLE_POLL_MS,
  });
  const { data: outgoing } = useSuspenseQuery({
    ...trpc.social.outgoing.queryOptions(),
    refetchInterval: running ? RUNNING_POLL_MS : IDLE_POLL_MS,
  });
  const { data: decided } = useSuspenseQuery({
    ...trpc.social.decided.queryOptions(),
    refetchInterval: running ? RUNNING_POLL_MS : IDLE_POLL_MS,
  });
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 py-6 sm:px-10 sm:py-10">
      <PageHeader
        title="Social"
        description="Replies for your brands wait here. You go through them in the Posts app on your computer, and Enter sends each one from the account of its brand."
      />
      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Waiting for you</h2>
        {waiting.length === 0 ? (
          <p className="rounded-panel bg-surface text-fg-muted p-6 text-sm">
            Nothing waits. Add your brands in Settings, then look for threads to
            answer.
          </p>
        ) : (
          <ul className="rounded-panel bg-surface divide-line divide-y">
            {waiting.map((item) => (
              <WaitingItem key={item.id} item={item} />
            ))}
          </ul>
        )}
      </section>
      {outgoing.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-medium">Approved</h2>
          <ul className="rounded-panel bg-surface divide-line divide-y">
            {outgoing.map((item) => (
              <OutgoingItem key={item.id} item={item} />
            ))}
          </ul>
        </section>
      ) : null}
      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Runs</h2>
        <WorkerRow running={running} />
        {runs.length > 0 ? (
          <ul className="rounded-panel bg-surface divide-line divide-y">
            {runs.map((run) => (
              <RunRow key={run.id} run={run} open={run.state === "running"} />
            ))}
          </ul>
        ) : null}
      </section>
      {decided.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-medium">History</h2>
          <ul className="rounded-panel bg-surface divide-line divide-y">
            {decided.map((item) => (
              <DecidedItem key={item.id} item={item} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
