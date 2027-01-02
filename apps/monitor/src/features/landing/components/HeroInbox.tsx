import type { HeroScene } from "~/features/landing/hero-script";
import { IssueRow } from "~/features/issues/components/IssueRow";
import { NOW, olderIssues, orderIssue } from "~/features/landing/demo-inbox";

export function HeroInbox({ scene }: { scene: HeroScene }) {
  return (
    <div
      data-sheet="hub"
      className="mon-inbox rounded-panel bg-surface shadow-menu overflow-hidden"
    >
      <div
        data-on={scene.events > 0 || undefined}
        className="mon-row mon-new relative"
      >
        <div>
          <IssueRow
            issue={orderIssue(scene.events || 1, scene.fixed)}
            now={NOW}
            showProject
          />
          <span data-link="issue" className="mon-under" />
        </div>
      </div>
      {olderIssues.map((item, index) => (
        <div
          key={item.id}
          data-on={index === 0 || scene.events === 0 || undefined}
          className="mon-row"
        >
          <div>
            <IssueRow issue={item} now={NOW} showProject />
          </div>
        </div>
      ))}
    </div>
  );
}
