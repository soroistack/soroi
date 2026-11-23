import { api } from "../app/api";
import { refresh } from "../app/router";
import type { RunnersView as View } from "../app/types";
import { EmptyState } from "../ui/EmptyState";
import { FormError } from "../ui/FormError";
import { panel } from "../ui/panel";
import { SectionHeader } from "../ui/SectionHeader";
import { useAction } from "../ui/useAction";
import { useLiveRefresh } from "../pipelines/useLiveRefresh";
import { RunnerRow } from "./RunnerRow";
import { RunnerSetup } from "./RunnerSetup";
import { UsageSummary } from "./UsageSummary";

export function RunnersView({ view }: { view: View }) {
  const remove = useAction(async (id: number) => {
    await api("DELETE", `/api/runners/${id}`);
    await refresh();
  });
  useLiveRefresh(view.usage.slotsInUse > 0 || view.usage.waitingJobs > 0, 5000);
  return (
    <section className="space-y-4">
      <SectionHeader title="Runners" description="Runners build your pipelines. Add one, then pick the projects it builds." />
      <UsageSummary usage={view.usage} />
      {view.runners.length === 0 ? (
        <EmptyState title="No runners yet" icon="server">
          Add one with the commands below. Pipelines wait until a runner is online.
        </EmptyState>
      ) : (
        <ul className={`${panel} divide-y divide-line`}>
          {view.runners.map((r) => (
            <RunnerRow key={r.id} runner={r} projects={view.projects} isAdmin={view.isAdmin} onRemove={() => remove.run(r.id)} />
          ))}
        </ul>
      )}
      <FormError message={remove.error} />
      <h3 className="pt-4 text-base font-semibold">Add a runner</h3>
      <RunnerSetup token={view.token} baseUrl={view.baseUrl} />
    </section>
  );
}
