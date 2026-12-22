import type { EventType } from "~/features/emails/email-status";
import type { EventView } from "~/features/emails/server/service";
import { useMoment } from "~/features/clock/use-moment";
import { STATUS_LABELS } from "~/features/emails/email-status";

function explain(type: EventType, detail: EventView["detail"]) {
  if (type === "bounced" && detail.kind === "Permanent")
    return "The address does not take e-mail. It gets no more e-mail from this workspace.";
  if (type === "bounced")
    return "The receiving server gave up. The address can get e-mail again.";
  if (type === "complained")
    return "The person marked it as spam. They get no more e-mail from this workspace.";
  if (type === "suppressed")
    return detail.reason === "manual"
      ? "Not sent: the address is blocked by hand."
      : `Not sent: the address ${detail.reason} earlier.`;
  if (type === "delivery_delayed")
    return "The receiving server does not answer yet. Amazon keeps trying.";
  return null;
}

export function EventItem({
  title,
  at,
  recipient,
  detail = {},
}: {
  title: "Accepted" | EventType;
  at: Date;
  recipient?: string;
  detail?: EventView["detail"];
}) {
  const moment = useMoment();
  const text = title === "Accepted" ? null : explain(title, detail);
  return (
    <li className="grid gap-x-4 sm:grid-cols-[8rem_1fr]">
      <time
        dateTime={at.toISOString()}
        className="text-caption text-fg-subtle tabular-nums sm:pt-0.5"
      >
        {moment(at)}
      </time>
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-sm font-medium wrap-break-word">
          {title === "Accepted" ? title : STATUS_LABELS[title]}
          {recipient ? (
            <span className="text-fg-muted font-normal"> {recipient}</span>
          ) : null}
        </p>
        {text ? <p className="text-fg-muted text-sm">{text}</p> : null}
        {detail.message ? (
          <p className="text-fg-subtle font-mono text-xs wrap-break-word">
            {detail.message}
          </p>
        ) : null}
      </div>
    </li>
  );
}
