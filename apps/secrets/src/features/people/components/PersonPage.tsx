import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { RotationList } from "~/features/access/components/RotationList";
import { ActivityList } from "~/features/activity/components/ActivityList";
import { RevokeAllButton } from "~/features/people/components/RevokeAllButton";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { formatTime } from "~/ui/format-time";
import { PageHeader } from "~/ui/PageHeader";
import { personName } from "~/ui/person-name";

export function PersonPage() {
  const trpc = useTRPC();
  const { userId } = useParams({ from: "/_app/people/$userId" });
  const { data } = useSuspenseQuery(trpc.people.get.queryOptions({ userId }));
  const { data: activity } = useSuspenseQuery(
    trpc.activity.list.queryOptions({ userId }),
  );
  const name = personName(data.user);
  const active = data.history.filter((row) => !row.revokedAt);
  const stillHasAccess = active.length > 0 || data.role !== null;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 py-8 sm:px-8">
      <div className="flex flex-col gap-2">
        <Link
          to="/people"
          className="text-fg-subtle hover:text-fg text-caption"
        >
          People
        </Link>
        <PageHeader
          title={name}
          description={
            <>
              {data.user.email}.{" "}
              {data.role
                ? `${data.role[0]!.toUpperCase()}${data.role.slice(1)} since ${formatTime(data.joinedAt!)}.`
                : "Not in the workspace."}
            </>
          }
          actions={
            data.canRevoke && stillHasAccess ? (
              <RevokeAllButton userId={userId} name={name} />
            ) : null
          }
        />
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-base font-medium tracking-tight">
          Projects
        </h2>
        {data.history.length === 0 ? (
          <p className="text-fg-muted text-sm">No access to any project.</p>
        ) : (
          <ul className="rounded-panel border-line bg-surface flex flex-col border">
            {data.history.map((row) => (
              <li
                key={row.accessId}
                className="border-line flex flex-wrap items-center gap-3 border-b px-4 py-2.5 text-sm last:border-b-0"
              >
                <Link
                  to="/p/$projectId/access"
                  params={{ projectId: row.projectId }}
                  className="min-w-0 flex-1 truncate font-medium hover:underline"
                >
                  {row.projectName}
                </Link>
                <span className="text-fg-subtle text-caption">
                  {formatTime(row.grantedAt)}
                  {row.revokedAt ? ` to ${formatTime(row.revokedAt)}` : ""}
                </span>
                {row.revokedAt ? (
                  <Badge>Ended</Badge>
                ) : (
                  <Badge tone="accent">
                    {row.canEdit ? "Can edit" : "Can read"}
                  </Badge>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-base font-medium tracking-tight">
            To rotate
          </h2>
          <p className="text-fg-muted text-sm">
            Secrets {name} could see before their access ended. Start with the
            ones they opened.
          </p>
        </div>
        <RotationList
          items={data.rotation}
          now={data.now}
          emptyText={
            stillHasAccess
              ? `${name} still has access. Revoke it to see what to rotate.`
              : "Nothing to rotate."
          }
        />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-base font-medium tracking-tight">
          Activity
        </h2>
        <ActivityList rows={activity.rows} now={activity.now} />
      </section>
    </main>
  );
}
