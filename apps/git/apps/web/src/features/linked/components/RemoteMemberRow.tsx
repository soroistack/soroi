import type { MemberRole, RemoteMember } from "~/features/linked/linked";
import { Avatar } from "~/ui/Avatar";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { Select } from "~/ui/Select";

export function RemoteMemberRow({
  member,
  roles,
  busy,
  onRole,
  onRemove,
}: {
  member: RemoteMember;
  roles: MemberRole[];
  busy: boolean;
  onRole: (role: string) => void;
  onRemove: () => void;
}) {
  const known = roles.some((r) => r.value === member.role);
  return (
    <li className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
      <Avatar name={member.username} size="sm" />
      <span className="min-w-0 flex-1 truncate text-sm">
        <span className="font-medium">{member.username}</span>
        {member.name && member.name !== member.username && (
          <span className="text-fg-muted ml-2">{member.name}</span>
        )}
      </span>
      {member.pending && <Badge tone="accent">Invited</Badge>}
      <Select
        className="text-caption h-8"
        value={member.role}
        onChange={(e) => onRole(e.target.value)}
        disabled={busy}
        aria-label={`Role of ${member.username}`}
      >
        {!known && <option value={member.role}>{member.role}</option>}
        {roles.map((r) => (
          <option key={r.value} value={r.value}>
            {r.label}
          </option>
        ))}
      </Select>
      <Button size="sm" variant="danger" onClick={onRemove} disabled={busy}>
        Remove
      </Button>
    </li>
  );
}
