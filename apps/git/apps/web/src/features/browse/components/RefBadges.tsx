import type { GraphRef } from "~/features/browse/graph";
import { Badge } from "~/ui/Badge";
import { Icon } from "~/ui/Icon";

const shown = 2;

export function RefBadges({ refs }: { refs?: GraphRef[] }) {
  if (!refs?.length) return null;
  const rest = refs.length - shown;
  return (
    <span
      className="flex shrink-0 items-center gap-1"
      title={refs.map((r) => r.name).join(", ")}
    >
      {refs.slice(0, shown).map((r) => (
        <Badge
          key={r.kind + r.name}
          tone={r.isDefault ? "accent" : "neutral"}
          mono
        >
          <Icon name={r.kind === "tag" ? "tag" : "branch"} className="size-3" />
          <span className="max-w-40 truncate">{r.name}</span>
        </Badge>
      ))}
      {rest > 0 && <Badge mono>+{rest}</Badge>}
    </span>
  );
}
