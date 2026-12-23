import { KeyRound } from "lucide-react";
import { ConfirmButton } from "~/ui/ConfirmButton";
import { formatRelative } from "~/ui/format-relative";
import { formatTime } from "~/ui/format-time";

export function TokenRow({
  token,
  now,
  onRevoke,
}: {
  token: {
    id: string;
    name: string;
    prefix: string;
    createdAt: Date;
    lastUsedAt: Date | null;
  };
  now: Date;
  onRevoke: (id: string) => Promise<void>;
}) {
  return (
    <li className="flex items-center gap-3 px-4 py-3.5 sm:gap-4 sm:px-5">
      <span className="bg-raised text-fg-muted rounded-control grid size-9 shrink-0 place-items-center">
        <KeyRound className="size-4" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-medium">{token.name}</span>
        <span className="text-fg-muted text-caption">
          {token.lastUsedAt
            ? `Last used ${formatRelative(token.lastUsedAt, now)}`
            : "Not used yet"}
        </span>
        <span className="text-fg-subtle text-caption">
          <span className="font-mono">{token.prefix}…</span>, made on{" "}
          {formatTime(token.createdAt)}
        </span>
      </div>
      <ConfirmButton
        size="sm"
        variant="ghost"
        confirmLabel="Revoke now"
        onConfirm={() => void onRevoke(token.id)}
      >
        Revoke
      </ConfirmButton>
    </li>
  );
}
