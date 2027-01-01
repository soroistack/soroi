import type { CSSProperties } from "react";
import type { DemoMerge } from "~/features/landing/demo-repo";
import { CommitGraph } from "~/features/browse/components/CommitGraph";
import { RefBadges } from "~/features/browse/components/RefBadges";
import { graphWidth } from "~/features/browse/graph-lanes";
import { demoGraph } from "~/features/landing/demo-repo";
import { Avatar } from "~/ui/Avatar";

export function DemoGraph({ state }: { state: DemoMerge }) {
  const { rows, refs, lanes } = demoGraph(state);
  return (
    <div
      className="git-graph relative"
      style={{ "--graph-w": `${graphWidth(lanes)}px` } as CSSProperties}
    >
      <CommitGraph rows={rows} lanes={lanes} />
      <ul>
        {rows.map((row) => (
          <li
            key={row.sha}
            className="flex h-9 items-center gap-3 pr-4 pl-(--graph-w) text-sm"
          >
            <RefBadges refs={refs[row.sha]} />
            <span className="min-w-0 flex-1 truncate">{row.subject}</span>
            <Avatar name={row.authorName} size="sm" />
          </li>
        ))}
      </ul>
    </div>
  );
}
