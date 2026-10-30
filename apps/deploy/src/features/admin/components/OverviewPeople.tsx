import type { PlatformOverview } from "~/features/admin/admin-types";
import { OverviewSection } from "~/features/admin/components/OverviewSection";
import { Sparkline } from "~/features/admin/components/Sparkline";
import { WorkspaceSearchTable } from "~/features/admin/components/WorkspaceSearchTable";
import { GlassPanel } from "~/ui/GlassPanel";

interface OverviewPeopleProps {
  overview: PlatformOverview;
  q: string | undefined;
}

export function OverviewPeople({ overview, q }: OverviewPeopleProps) {
  const { users, workspaces } = overview;
  const states = [
    { label: "Active", value: workspaces.active },
    { label: "Suspended", value: workspaces.suspended },
    { label: "With a card", value: workspaces.withCard },
    { label: "Card failed", value: workspaces.cardFailed },
    { label: "Not placed in a project", value: workspaces.unplaced },
    { label: "Unpaid: past due", value: workspaces.unpaid.pastDue },
    { label: "Unpaid: blocked", value: workspaces.unpaid.blocked },
    { label: "Unpaid: powered off", value: workspaces.unpaid.powerOff },
    { label: "Unpaid: up for deletion", value: workspaces.unpaid.delete },
  ];

  return (
    <OverviewSection id="people" title="Users and workspaces">
      <div className="grid gap-3 lg:grid-cols-[2fr_3fr]">
        <GlassPanel className="flex flex-col gap-3 p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-fg text-sm font-medium">Sign-ups, 30 days</h3>
            <span className="text-fg font-mono text-sm tabular-nums">
              {users.last30Days}
            </span>
          </div>
          <Sparkline
            values={users.daily}
            label={`${users.last30Days} sign-ups in the last 30 days, ${users.last7Days} in the last 7`}
          />
          <p className="text-fg-subtle font-mono text-xs tabular-nums">
            {users.last7Days} in the last 7 days
          </p>
        </GlassPanel>
        <GlassPanel className="p-5">
          <h3 className="text-fg mb-3 text-sm font-medium">Workspace states</h3>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
            {states.map((state) => (
              <div key={state.label} className="flex flex-col">
                <dt className="text-fg-muted text-xs">{state.label}</dt>
                <dd className="font-mono text-sm tabular-nums">
                  {state.value}
                </dd>
              </div>
            ))}
          </dl>
        </GlassPanel>
      </div>
      <WorkspaceSearchTable q={q} />
    </OverviewSection>
  );
}
