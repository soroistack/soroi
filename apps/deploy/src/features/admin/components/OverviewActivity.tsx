import type { PlatformOverview } from "~/features/admin/admin-types";
import { Link } from "@tanstack/react-router";
import { OverviewSection } from "~/features/admin/components/OverviewSection";
import { PlatformEventList } from "~/features/admin/components/PlatformEventList";
import { GlassPanel } from "~/ui/GlassPanel";

export function OverviewActivity({
  activity,
}: {
  activity: PlatformOverview["activity"];
}) {
  return (
    <OverviewSection id="activity" title="Activity">
      <div className="grid gap-3 lg:grid-cols-2">
        <GlassPanel className="flex flex-col gap-2 p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-fg text-sm font-medium">Operator actions</h3>
            <Link
              to="/admin/activity"
              search={{ actorType: "operator" }}
              className="text-fg-muted hover:text-ion text-xs"
            >
              All operator actions
            </Link>
          </div>
          <PlatformEventList
            events={activity.operatorActions}
            empty="No operator action yet."
          />
        </GlassPanel>
        <GlassPanel className="flex flex-col gap-2 p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-fg text-sm font-medium">Across the platform</h3>
            <Link
              to="/admin/activity"
              className="text-fg-muted hover:text-ion text-xs"
            >
              Full audit log
            </Link>
          </div>
          <PlatformEventList
            events={activity.recentEvents}
            empty="No events yet."
          />
        </GlassPanel>
      </div>
    </OverviewSection>
  );
}
