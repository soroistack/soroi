import type { IssueData } from "~/features/issues/issue-types";
import { Panel } from "~/features/issues/components/Panel";

export function TagList({ tags }: { tags: IssueData["tags"] }) {
  if (tags.length === 0) return null;
  return (
    <Panel title="Tags">
      <dl className="flex flex-col gap-3">
        {tags.map((tag) => (
          <div key={tag.key} className="flex flex-col gap-1">
            <dt className="text-caption text-fg-muted">{tag.key}</dt>
            {tag.top.map((item) => {
              const share = Math.round((item.count / tag.total) * 100);
              return (
                <dd
                  key={item.value}
                  className="rounded-chip relative overflow-hidden"
                >
                  <span
                    className="bg-accent/15 absolute inset-y-0 left-0"
                    style={{ width: `${share}%` }}
                  />
                  <span className="relative flex justify-between gap-2 px-2 py-0.5 font-mono text-xs">
                    <span className="truncate">{item.value}</span>
                    <span className="text-fg-subtle tabular-nums">
                      {share}%
                    </span>
                  </span>
                </dd>
              );
            })}
          </div>
        ))}
      </dl>
    </Panel>
  );
}
