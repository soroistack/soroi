import { Bot } from "lucide-react";
import { ConfirmButton } from "~/ui/ConfirmButton";
import { formatRelative } from "~/ui/format-relative";
import { formatTime } from "~/ui/format-time";

export function AgentRow({
  agent,
  now,
  onRevoke,
}: {
  agent: {
    id: string;
    clientName: string;
    label: string | null;
    createdAt: Date;
    lastUsedAt: Date | null;
  };
  now: Date;
  onRevoke: (id: string) => Promise<void>;
}) {
  return (
    <li className="flex items-center gap-3 px-4 py-3.5 sm:gap-4 sm:px-5">
      <span className="bg-raised text-fg-muted rounded-control grid size-9 shrink-0 place-items-center">
        <Bot className="size-4" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-medium">
          {agent.label ?? agent.clientName}
        </span>
        <span className="text-fg-muted text-caption">
          {agent.lastUsedAt
            ? `Last used ${formatRelative(agent.lastUsedAt, now)}`
            : "Not used yet"}
        </span>
        <span className="text-fg-subtle text-caption">
          {agent.label ? `${agent.clientName}, connected` : "Connected"} on{" "}
          {formatTime(agent.createdAt)}
        </span>
      </div>
      <ConfirmButton
        size="sm"
        variant="ghost"
        confirmLabel="Disconnect now"
        onConfirm={() => void onRevoke(agent.id)}
      >
        Disconnect
      </ConfirmButton>
    </li>
  );
}
