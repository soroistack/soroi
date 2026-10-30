import type { AuditActorType, AuditEventType } from "~/features/audit/audit";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { PlatformEventList } from "~/features/admin/components/PlatformEventList";
import { AUDIT_ACTOR_TYPES, AUDIT_EVENT_TYPES } from "~/features/audit/audit";
import { eventLabel } from "~/features/audit/components/audit-display";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";
import { Select } from "~/ui/Select";

export interface ActivitySearch {
  workspaceId?: string;
  actorType?: AuditActorType;
  type?: AuditEventType;
  cursor?: string;
}

const ALL = "all";

const ACTOR_ITEMS = [
  { value: ALL, label: "Every actor" },
  ...AUDIT_ACTOR_TYPES.map((value) => ({
    value,
    label:
      value === "mcp" ? "MCP" : value.charAt(0).toUpperCase() + value.slice(1),
  })),
];

const TYPE_ITEMS = [
  { value: ALL, label: "Every event" },
  ...AUDIT_EVENT_TYPES.map((value) => ({ value, label: eventLabel(value) })),
];

export function AdminActivity({ search }: { search: ActivitySearch }) {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const { data } = useSuspenseQuery(
    trpc.admin.activity.queryOptions({ ...search, limit: 50 }),
  );

  function filter(change: Partial<ActivitySearch>) {
    void navigate({
      to: "/admin/activity",
      search: { ...search, ...change, cursor: undefined },
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Activity"
        description="The audit log of every workspace and of the platform, newest first."
      />
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="activity-actor" className="sr-only">
          Actor
        </label>
        <Select
          id="activity-actor"
          items={ACTOR_ITEMS}
          value={search.actorType ?? ALL}
          onValueChange={(value) =>
            filter({
              actorType: value === ALL ? undefined : (value as AuditActorType),
            })
          }
          className="w-44"
        />
        <label htmlFor="activity-type" className="sr-only">
          Event
        </label>
        <Select
          id="activity-type"
          items={TYPE_ITEMS}
          value={search.type ?? ALL}
          onValueChange={(value) =>
            filter({
              type: value === ALL ? undefined : (value as AuditEventType),
            })
          }
          className="w-64"
        />
        {search.workspaceId ? (
          <Link
            to="/admin/activity"
            search={{ ...search, workspaceId: undefined, cursor: undefined }}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            Show every workspace
          </Link>
        ) : null}
      </div>
      <GlassPanel className="p-5">
        <PlatformEventList events={data.items} empty="No events match." />
      </GlassPanel>
      <div className="flex gap-2">
        {search.cursor ? (
          <Link
            to="/admin/activity"
            search={{ ...search, cursor: undefined }}
            className={buttonVariants({ variant: "secondary" })}
          >
            Newest
          </Link>
        ) : null}
        {data.nextCursor ? (
          <Link
            to="/admin/activity"
            search={{ ...search, cursor: data.nextCursor }}
            className={buttonVariants({ variant: "secondary" })}
          >
            Older events
          </Link>
        ) : null}
      </div>
    </div>
  );
}
