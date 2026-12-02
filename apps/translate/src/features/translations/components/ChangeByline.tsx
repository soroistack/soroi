import type { ChangeSourceName } from "~/features/translations/translations";
import { Link } from "@tanstack/react-router";
import { SOURCE_LABELS } from "~/features/translations/translations";
import { Badge } from "~/ui/Badge";
import { formatTime } from "~/ui/format-time";

interface ChangeBylineProps {
  number: number;
  slug: string;
  authorName: string | null;
  source: ChangeSourceName;
  tokenName: string | null;
  createdAt: Date;
}

// "#12 · Mari · MCP · 23 Nov 2026, 14:02". The badge title names the token or the agent.
export function ChangeByline({
  number,
  slug,
  authorName,
  source,
  tokenName,
  createdAt,
}: ChangeBylineProps) {
  return (
    <p className="text-caption text-fg-subtle flex flex-wrap items-center gap-x-2 gap-y-1">
      <Link
        to="/p/$project/changes/$number"
        params={{ project: slug, number: String(number) }}
        className="text-fg-muted hover:text-accent font-mono"
      >
        #{number}
      </Link>
      <span>{authorName ?? "Deleted user"}</span>
      <Badge
        tone={source === "web" ? "neutral" : "accent"}
        title={
          tokenName
            ? `${source === "mcp" ? "Agent" : "Token"}: ${tokenName}`
            : undefined
        }
      >
        {SOURCE_LABELS[source]}
      </Badge>
      <time dateTime={createdAt.toISOString()}>{formatTime(createdAt)}</time>
    </p>
  );
}
