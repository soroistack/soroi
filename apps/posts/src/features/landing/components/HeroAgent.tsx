import type { HeroScene } from "~/features/landing/hero-script";
import { cn } from "@soroi/ui";

export function HeroAgent({ scene }: { scene: HeroScene }) {
  return (
    <div className="posts-agent rounded-panel shadow-menu flex flex-col gap-4 p-5 font-mono text-sm leading-6">
      <p className="opacity-60">Claude Code on Mari's laptop</p>
      <p>
        <span className="posts-prompt">&gt; </span>
        Cream buns are back for Shrove Tuesday. Make three designs in Soroi
        Posts.
        {scene.agent === "waiting" ? <span className="trail-caret" /> : null}
      </p>
      <p
        className={cn(
          "flex items-center gap-2.5",
          scene.agent === "waiting" && "invisible",
        )}
      >
        <span data-state={scene.agent} className="posts-light" />
        soroi posts_create_post
      </p>
      <p className={cn(scene.agent !== "done" && "invisible")}>
        Done. Three designs in the look of Pagar Tamm. Pick one.
      </p>
      <span data-link="round" className="posts-reply" />
    </div>
  );
}
