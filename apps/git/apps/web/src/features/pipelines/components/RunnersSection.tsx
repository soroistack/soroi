import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { ConfirmSignIn } from "~/features/accounts/components/ConfirmSignIn";
import { RunnerRow } from "~/features/pipelines/components/RunnerRow";
import { RunnerSetup } from "~/features/pipelines/components/RunnerSetup";
import { UsageSummary } from "~/features/pipelines/components/UsageSummary";
import { useLiveRefresh } from "~/features/pipelines/use-live-refresh";
import { useTRPC } from "~/platform/trpc-client";
import { EmptyState } from "~/ui/EmptyState";
import { FormError } from "~/ui/FormError";
import { panel } from "~/ui/panel";
import { SectionHeader } from "~/ui/SectionHeader";

export function RunnersSection() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const options = trpc.runners.view.queryOptions();
  const { data: view } = useSuspenseQuery(options);
  const remove = useMutation(
    trpc.runners.remove.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({ queryKey: options.queryKey }),
    }),
  );
  useLiveRefresh(
    options.queryKey,
    view.usage.slotsInUse > 0 || view.usage.waitingJobs > 0,
    5000,
  );
  return (
    <section className="space-y-4">
      <SectionHeader
        title="Runners"
        description="Runners build your pipelines. Add one, then pick the projects it builds."
      />
      <UsageSummary usage={view.usage} />
      {view.runners.length === 0 ? (
        <EmptyState title="No runners yet" icon="server">
          Add one with the commands below. Pipelines wait until a runner is
          online.
        </EmptyState>
      ) : (
        <ul className={`${panel} divide-line divide-y`}>
          {view.runners.map((r) => (
            <RunnerRow
              key={r.id}
              runner={r}
              projects={view.projects}
              isAdmin={view.isAdmin}
              onRemove={() => remove.mutate({ id: r.id })}
            />
          ))}
        </ul>
      )}
      <FormError message={remove.error?.message ?? ""} />
      <h3 className="pt-4 text-base font-semibold">Add a runner</h3>
      {view.token ? (
        <RunnerSetup token={view.token} baseUrl={view.baseUrl} />
      ) : (
        <ConfirmSignIn />
      )}
    </section>
  );
}
