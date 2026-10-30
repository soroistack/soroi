import type { StorageBoxDetailData } from "~/features/storage-boxes/storage-box-types";
import { Trash2 } from "lucide-react";
import { Badge } from "~/ui/Badge";
import { CopyButton } from "~/ui/CopyButton";
import { GlassPanel } from "~/ui/GlassPanel";
import { IconButton } from "~/ui/IconButton";

interface SubaccountListProps {
  subaccounts: StorageBoxDetailData["subaccounts"];
  disabled: boolean;
  onDelete: (subaccountId: number) => void;
}

export function SubaccountList({
  subaccounts,
  disabled,
  onDelete,
}: SubaccountListProps) {
  return (
    <GlassPanel>
      <ul className="divide-line divide-y">
        {subaccounts.map((sub) => (
          <li
            key={sub.id}
            className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-5"
          >
            <span className="flex items-center gap-2 font-mono text-sm">
              {sub.username}
              <CopyButton value={sub.username} label="user name" />
            </span>
            <span className="text-fg-muted font-mono text-sm">
              /{sub.homeDirectory}
            </span>
            {sub.access.readonly ? <Badge>Read only</Badge> : null}
            {sub.description ? (
              <span className="text-fg-muted text-sm">{sub.description}</span>
            ) : null}
            <IconButton
              size="sm"
              className="ml-auto"
              label={`Delete sub-account ${sub.username}`}
              icon={<Trash2 />}
              disabled={disabled}
              onClick={() => onDelete(sub.id)}
            />
          </li>
        ))}
        {subaccounts.length === 0 ? (
          <li className="text-fg-muted px-5 py-4 text-sm">
            No sub-accounts. Add one per server, so each sees only its own
            folder.
          </li>
        ) : null}
      </ul>
    </GlassPanel>
  );
}
