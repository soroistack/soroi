import { Bot } from "lucide-react";
import { ConfirmButton } from "~/ui/ConfirmButton";
import { formatRelative } from "~/ui/format-relative";

export type Agent = {
  id: string;
  clientName: string;
  createdAt: Date;
  lastUsedAt: Date | null;
};

export function AgentRow({
  agent,
  now,
  onRevoke,
}: {
  agent: Agent;
  now: Date;
  onRevoke: (id: string) => void;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5">
      <Bot className="text-fg-subtle size-5 shrink-0" />
      <div className="flex min-w-0 flex-1 basis-48 flex-col gap-0.5">
        <span className="text-sm font-medium">{agent.clientName}</span>
        <span className="text-fg-muted text-sm">
          Connected {formatRelative(agent.createdAt, now)}
          {" · "}
          {agent.lastUsedAt
            ? `last used ${formatRelative(agent.lastUsedAt, now)}`
            : "not used yet"}
        </span>
      </div>
      <ConfirmButton
        size="sm"
        confirmLabel="Disconnect now"
        onConfirm={() => onRevoke(agent.id)}
      >
        Disconnect
      </ConfirmButton>
    </li>
  );
}
