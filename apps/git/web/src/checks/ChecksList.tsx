import type { CheckStatus } from "../app/types";
import { panel } from "../ui/panel";
import { RelativeTime } from "../ui/RelativeTime";
import { StatusIcon } from "./StatusIcon";

const summary = { success: "All checks passed", failure: "Some checks failed", pending: "Checks are running" };

export function ChecksList({ checks, combined }: { checks: CheckStatus[]; combined: "" | keyof typeof summary }) {
  if (checks.length === 0) return null;
  return (
    <div className={`${panel} overflow-hidden`}>
      <div className="flex items-center gap-2.5 border-b border-line bg-raised/40 px-4 py-2.5 text-sm font-medium sm:px-5">
        <StatusIcon state={combined} />
        {combined && summary[combined]}
        <span className="ml-auto font-mono text-xs font-normal text-fg-subtle">{checks.length}</span>
      </div>
      <ul className="divide-y divide-line">
        {checks.map((c) => (
          <li key={c.context} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2.5 text-sm sm:flex-nowrap sm:px-5">
            <StatusIcon state={c.state} />
            <span className="font-mono text-caption text-fg">{c.context}</span>
            <span className="order-last w-full truncate pl-7 text-fg-muted sm:order-none sm:w-auto sm:min-w-0 sm:flex-1 sm:pl-0">{c.description}</span>
            <span className="ml-auto shrink-0 text-xs text-fg-subtle sm:ml-0">
              <RelativeTime unix={c.updated_at} />
            </span>
            {c.target_url && (
              <a href={c.target_url} target="_blank" rel="noreferrer noopener" className="shrink-0 rounded-chip text-xs text-accent hover:underline">
                Details
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
