import type { Finding } from "~/features/middleware/design-lint";
import { Link } from "@tanstack/react-router";
import { CircleAlert, TriangleAlert } from "lucide-react";

export function FindingsList({
  slug,
  findings,
}: {
  slug: string;
  findings: Finding[];
}) {
  if (findings.length === 0)
    return (
      <p className="text-fg-muted text-sm">
        No findings. The design follows the rules.
      </p>
    );
  return (
    <ul className="divide-line border-line rounded-panel bg-surface divide-y border">
      {findings.map((finding, position) => (
        <li
          key={`${finding.rule}-${finding.nodeId}-${position}`}
          className="flex items-start gap-3 px-4 py-2.5 text-sm"
        >
          {finding.severity === "error" ? (
            <CircleAlert className="text-danger mt-0.5 size-4 shrink-0" />
          ) : (
            <TriangleAlert className="text-warn mt-0.5 size-4 shrink-0" />
          )}
          <span className="text-fg min-w-0 flex-1">{finding.message}</span>
          <span className="text-fg-subtle font-mono text-xs">
            {finding.rule}
          </span>
          {finding.nodeId ? (
            <Link
              to="/p/$project"
              params={{ project: slug }}
              search={{ node: finding.nodeId }}
              className="text-accent text-caption shrink-0 hover:underline"
            >
              Show
            </Link>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
