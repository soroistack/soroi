import type { CheckStatus, CombinedState } from "~/features/checks/checks";
import { StatusIcon } from "~/features/checks/components/StatusIcon";
import { panel } from "~/ui/panel";
import { RelativeTime } from "~/ui/RelativeTime";

const summary = {
  success: "All checks passed",
  failure: "Some checks failed",
  pending: "Checks are running",
};

export function ChecksList({
  checks,
  combined,
}: {
  checks: CheckStatus[];
  combined: CombinedState;
}) {
  if (checks.length === 0) return null;
  return (
    <div className={`${panel} overflow-hidden`}>
      <div className="border-line bg-raised/40 flex items-center gap-2.5 border-b px-4 py-2.5 text-sm font-medium sm:px-5">
        <StatusIcon state={combined} />
        {combined && summary[combined]}
        <span className="text-fg-subtle ml-auto font-mono text-xs font-normal">
          {checks.length}
        </span>
      </div>
      <ul className="divide-line divide-y">
        {checks.map((c) => (
          <li
            key={c.context}
            className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2.5 text-sm sm:flex-nowrap sm:px-5"
          >
            <StatusIcon state={c.state} />
            <span className="text-caption text-fg font-mono">{c.context}</span>
            <span className="text-fg-muted order-last w-full truncate pl-7 sm:order-none sm:w-auto sm:min-w-0 sm:flex-1 sm:pl-0">
              {c.description}
            </span>
            <span className="text-fg-subtle ml-auto shrink-0 text-xs sm:ml-0">
              <RelativeTime unix={c.updated_at} />
            </span>
            {c.target_url && (
              <a
                href={c.target_url}
                target="_blank"
                rel="noreferrer noopener"
                className="rounded-chip text-accent shrink-0 text-xs hover:underline"
              >
                Details
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
