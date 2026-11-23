import type { CheckStatus } from "../app/types";
import { RelativeTime } from "../ui/RelativeTime";
import { StatusIcon } from "./StatusIcon";

const summary = { success: "All checks passed", failure: "Some checks failed", pending: "Checks are running" };

export function ChecksList({ checks, combined }: { checks: CheckStatus[]; combined: "" | keyof typeof summary }) {
  if (checks.length === 0) return null;
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-panel">
      <div className="flex items-center gap-2 border-b border-line bg-raised px-4 py-2 text-sm font-medium">
        <StatusIcon state={combined} />
        {combined && summary[combined]}
      </div>
      <ul className="divide-y divide-line">
        {checks.map((c) => (
          <li key={c.context} className="flex items-center gap-3 px-4 py-2 text-sm">
            <StatusIcon state={c.state} />
            <span className="font-medium">{c.context}</span>
            <span className="min-w-0 flex-1 truncate text-muted">{c.description}</span>
            <span className="shrink-0 text-xs text-faint">
              <RelativeTime unix={c.updated_at} />
            </span>
            {c.target_url && (
              <a href={c.target_url} target="_blank" rel="noreferrer noopener" className="shrink-0 text-xs text-accent hover:underline">
                Details
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
