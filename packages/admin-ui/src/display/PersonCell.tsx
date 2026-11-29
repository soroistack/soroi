import type { ReactNode } from "react";
import { Avatar } from "./Avatar";

interface PersonCellProps {
  name: string;
  // Second line, e.g. an e-mail or a company.
  detail?: ReactNode;
  avatarUrl?: string;
  // Hides the avatar in dense tables.
  avatar?: boolean;
}

export function PersonCell({
  name,
  detail,
  avatarUrl,
  avatar = true,
}: PersonCellProps) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {avatar ? <Avatar name={name} src={avatarUrl} /> : null}
      <div className="flex min-w-0 flex-col">
        <span className="text-fg truncate">{name}</span>
        {detail ? (
          <span className="text-fg-muted truncate text-xs">{detail}</span>
        ) : null}
      </div>
    </div>
  );
}
