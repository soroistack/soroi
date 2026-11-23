import { Badge } from "../ui/Badge";
import { Icon } from "../ui/Icon";

export function VisibilityBadge({ isPrivate }: { isPrivate: boolean }) {
  return (
    <Badge>
      <Icon name={isPrivate ? "lock" : "globe"} className="size-3" />
      {isPrivate ? "Private" : "Public"}
    </Badge>
  );
}
