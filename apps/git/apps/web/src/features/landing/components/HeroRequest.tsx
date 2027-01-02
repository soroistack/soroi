import type { HeroScene } from "~/features/landing/hero-script";
import { InlineDiffBody } from "~/features/browse/components/InlineDiffBody";
import { StatusIcon } from "~/features/checks/components/StatusIcon";
import {
  DEMO_BRANCH,
  DEMO_FILE,
  sundayHunk,
} from "~/features/landing/demo-repo";
import { MrStateBadge } from "~/features/merge-requests/components/MrStateBadge";
import { Avatar } from "~/ui/Avatar";
import { Icon } from "~/ui/Icon";

const row = "flex min-h-12 items-center gap-3 px-5 text-sm";

export function HeroRequest({ scene }: { scene: HeroScene }) {
  return (
    <div
      data-sheet="hub"
      className="rounded-panel bg-surface shadow-menu overflow-hidden"
    >
      <div className="flex flex-col gap-3 px-5 pt-5 pb-4">
        <p className="font-display text-xl font-medium tracking-tight">
          Open on Sundays{" "}
          <span className="text-fg-subtle font-sans font-normal">!12</span>
        </p>
        <p className="text-fg-muted flex flex-wrap items-center gap-2 text-sm">
          <MrStateBadge state={scene.merged ? "merged" : "open"} />
          <span>
            <span className="text-fg font-medium">mari</span>{" "}
            {scene.merged ? "merged" : "wants to merge"}{" "}
            <span className="font-mono text-xs">{DEMO_BRANCH}</span> into{" "}
            <span className="font-mono text-xs">main</span>
          </span>
        </p>
      </div>
      <p className="bg-raised/60 px-5 py-2 font-mono text-xs">{DEMO_FILE}</p>
      <div className="git-diff overflow-hidden font-mono text-xs leading-6">
        <InlineDiffBody
          hunks={[sundayHunk(scene.pushed ? 22 : 24)]}
          path={DEMO_FILE}
          comments={[]}
          formAt=""
          setFormAt={() => undefined}
        />
      </div>
      <div
        data-on={scene.comment || undefined}
        className="git-step bg-raised/60 flex items-center gap-3 px-5 py-3"
      >
        <Avatar name="jaan" size="sm" />
        <span className="min-w-0">
          The neighbours sleep by then. Can we{" "}
          <span data-link="push" className="trail-link">
            close at 22
          </span>
          ?
        </span>
      </div>
      <p className={row}>
        <StatusIcon state={scene.checks} />
        {scene.checks === "success"
          ? "All checks passed."
          : "Checks are still running."}
      </p>
      <p className={row}>
        <Icon
          name="check"
          className={`size-4 ${scene.approved ? "text-ion" : "text-fg-subtle"}`}
        />
        {scene.approved ? (
          <span>
            Approved by <span className="font-medium">jaan</span>
          </span>
        ) : (
          <span className="text-fg-muted">No approvals yet</span>
        )}
      </p>
      <p className={`${row} min-h-16`}>
        <Icon
          name="merge"
          className={`size-4 ${scene.merged ? "text-plasma" : "text-fg-subtle"}`}
        />
        <span data-link="main" className="py-2">
          {scene.merged ? "Merged by mari." : "No conflicts with main."}
        </span>
        <span
          data-on={!scene.merged || undefined}
          data-ready={scene.approved || undefined}
          className="git-merge git-step rounded-control bg-accent text-accent-ink ml-auto flex h-9 items-center px-4 font-medium"
        >
          Merge
        </span>
      </p>
    </div>
  );
}
