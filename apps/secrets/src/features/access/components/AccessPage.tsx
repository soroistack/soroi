import { useSuspenseQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { AccessRow } from "~/features/access/components/AccessRow";
import { GrantForm } from "~/features/access/components/GrantForm";
import { RotationList } from "~/features/access/components/RotationList";
import { useTRPC } from "~/platform/trpc-client";
import { formatTime } from "~/ui/format-time";
import { personName } from "~/ui/person-name";

export function AccessPage() {
  const trpc = useTRPC();
  const { projectId } = useParams({ from: "/_app/p/$projectId/access" });
  const { data } = useSuspenseQuery(
    trpc.access.people.queryOptions({ projectId }),
  );

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-base font-medium tracking-tight">
            Who has access
          </h2>
          <p className="text-fg-muted text-sm">
            Each person has their own access. Revoke ends it at once and lists
            the secrets they could see.
          </p>
        </div>
        <ul className="rounded-panel border-line bg-surface shadow-highlight flex flex-col border">
          {data.active.map((row) => (
            <AccessRow
              key={row.accessId}
              projectId={projectId}
              row={row}
              canManage={data.canManage}
              isMe={row.userId === data.meId}
            />
          ))}
          {data.active.length === 0 ? (
            <li className="text-fg-muted px-4 py-3 text-sm">
              Nobody has access.
            </li>
          ) : null}
        </ul>
        {data.canManage ? (
          <GrantForm projectId={projectId} candidates={data.candidates} />
        ) : null}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-base font-medium tracking-tight">
            To rotate
          </h2>
          <p className="text-fg-muted text-sm">
            Secrets that someone who lost access could see. Change the value to
            clear a row.
          </p>
        </div>
        <RotationList
          items={data.rotation}
          now={data.now}
          showProject={false}
          emptyText="Nothing to rotate. Every secret changed after the last revoke."
        />
      </section>

      {data.past.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-base font-medium tracking-tight">
            Past access
          </h2>
          <ul className="text-fg-muted flex flex-col gap-1 text-sm">
            {data.past.map((row) => (
              <li key={row.accessId}>
                {personName(row)}, {row.canEdit ? "could edit" : "could read"},{" "}
                {formatTime(row.grantedAt)} to {formatTime(row.revokedAt!)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
