import type { IssueData } from "~/features/issues/issue-types";
import { Panel } from "~/features/issues/components/Panel";
import { formatTime } from "~/ui/format-time";

export function ReleaseInfo({ issue }: { issue: IssueData }) {
  const rows = [
    { label: "First seen", time: issue.firstSeen, release: issue.firstRelease },
    { label: "Last seen", time: issue.lastSeen, release: issue.lastRelease },
    ...(issue.regressedAt
      ? [
          {
            label: "Came back",
            time: issue.regressedAt,
            release: issue.lastRelease,
          },
        ]
      : []),
    ...(issue.resolvedAt
      ? [{ label: "Resolved", time: issue.resolvedAt, release: null }]
      : []),
  ];
  return (
    <Panel title="Timeline">
      <dl className="flex flex-col gap-3">
        {rows.map((row) => (
          <div key={row.label} className="flex flex-col">
            <dt className="text-caption text-fg-muted">{row.label}</dt>
            <dd className="text-sm">
              {formatTime(row.time)}
              {row.release ? (
                <span className="text-caption text-fg-subtle ml-2 font-mono">
                  {row.release}
                </span>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}
