import type { EventUser, RequestInfo } from "~/features/events/event-types";
import { Panel } from "~/features/issues/components/Panel";

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3 px-4 py-1.5">
      <dt className="text-caption text-fg-subtle">{label}</dt>
      <dd className="font-mono text-xs leading-5 break-all">{value}</dd>
    </div>
  );
}

export function RequestPanel({
  request,
  user,
}: {
  request: RequestInfo | null;
  user: EventUser | null;
}) {
  const userText = [user?.email, user?.id, user?.ipAddress]
    .filter(Boolean)
    .join(" · ");
  return (
    <Panel title="Request">
      <dl className="rounded-control border-line bg-surface border py-2">
        {request ? <Row label={request.method} value={request.url} /> : null}
        {userText ? <Row label="User" value={userText} /> : null}
        {Object.entries(request?.headers ?? {})
          .filter(([name]) => name.toLowerCase() !== "x-request-id")
          .map(([name, value]) => (
            <Row key={name} label={name} value={value} />
          ))}
      </dl>
    </Panel>
  );
}
