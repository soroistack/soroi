import type { HeroScene } from "~/features/landing/hero-script";
import { POST } from "~/features/landing/hero-script";

// A post in the village group. The link in it carries the name of the one who shares it.
export function HeroPost({ scene }: { scene: HeroScene }) {
  return (
    <div className="analytics-card rounded-panel bg-surface flex flex-col gap-4 p-5">
      <div className="flex items-center gap-3">
        <span className="bg-raised text-fg-muted grid size-9 place-items-center rounded-full text-xs font-semibold">
          JT
        </span>
        <span className="flex flex-col text-sm leading-5">
          <span className="font-semibold">Jaan Tamm</span>
          <span className="text-fg-subtle">Võsu village group</span>
        </span>
        <span
          data-posted={scene.posted || undefined}
          className="analytics-send rounded-control ml-auto px-3 py-1.5 text-sm font-medium"
        >
          {scene.posted ? "Posted" : "Post"}
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        <p>
          {POST.slice(0, scene.typed)}
          {scene.linked ? null : <span className="trail-caret" />}
          <span className="invisible">{POST.slice(scene.typed)}</span>
        </p>
        <p
          data-shown={scene.linked || undefined}
          className="analytics-link font-mono text-sm"
        >
          <span data-visit-link>adrusaun.ee/talv?utm_source=</span>
          <span data-link="site" data-exit="down" className="trail-link">
            jaan
          </span>
        </p>
      </div>
    </div>
  );
}
