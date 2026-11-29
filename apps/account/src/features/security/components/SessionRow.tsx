import { useState } from "react";
import { Monitor, Smartphone } from "lucide-react";
import { describeDevice } from "~/features/security/describe-device";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { formatRelative } from "~/ui/format-relative";
import { formatTime } from "~/ui/format-time";

const METHOD_LABEL: Record<string, string> = {
  password: "password",
  google: "Google",
  github: "GitHub",
  email_link: "e-mail link",
  dev: "dev login",
  token: "API token",
};

export function SessionRow({
  session,
  now,
  onRevoke,
}: {
  session: {
    id: string;
    method: string;
    ip: string | null;
    userAgent: string | null;
    createdAt: Date;
    lastSeenAt: Date;
    current: boolean;
  };
  now: Date;
  onRevoke: (id: string) => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const device = describeDevice(session.userAgent);
  const Icon = device.mobile ? Smartphone : Monitor;
  return (
    <li className="flex items-center gap-3 px-4 py-3.5 sm:gap-4 sm:px-5">
      <span className="bg-raised text-fg-muted rounded-control grid size-9 shrink-0 place-items-center">
        <Icon className="size-4" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
          {device.label}
          {session.current ? <Badge tone="add">This device</Badge> : null}
        </span>
        <span className="text-fg-muted text-caption">
          {session.current
            ? "Active now"
            : `Last seen ${formatRelative(session.lastSeenAt, now)}`}
          {session.ip ? (
            <>
              , from <span className="font-mono">{session.ip}</span>
            </>
          ) : null}
        </span>
        <span className="text-fg-subtle text-caption">
          Signed in with {METHOD_LABEL[session.method] ?? session.method} on{" "}
          {formatTime(session.createdAt)}
        </span>
      </div>
      {session.current ? null : (
        <Button
          size="sm"
          variant="ghost"
          loading={pending}
          onClick={async () => {
            setPending(true);
            await onRevoke(session.id);
            setPending(false);
          }}
        >
          Sign out
        </Button>
      )}
    </li>
  );
}
