import type { DesignSpec } from "~/features/designs/spec";
import type { HeroScene } from "~/features/landing/hero-script";
import { cn } from "@soroi/ui";
import { Check, MousePointer2 } from "lucide-react";
import { EditorOverlay } from "~/features/designs/components/EditorOverlay";
import { PostCanvas } from "~/features/designs/components/PostCanvas";
import { formatById } from "~/features/export/formats";
import { BRAND, bunCopies, pagarTamm } from "~/features/landing/demo-posts";
import { AGENT_HEADLINE } from "~/features/landing/hero-script";

const nothing = () => undefined;

export function HeroDesign({
  spec,
  index,
  scene,
}: {
  spec: DesignSpec;
  index: number;
  scene: HeroScene;
}) {
  const size = formatById(spec.base);
  const first = index === 0;
  const picked = first && scene.picked;
  const text =
    first || scene.editing === "no" ? scene.headline : AGENT_HEADLINE;
  const headline = spec.nodes.find((node) => node.id === "headline")!;
  return (
    <div
      data-out={scene.designs > index || undefined}
      data-open={scene.open || undefined}
      data-place={index}
      className="posts-design flex flex-col gap-2"
    >
      <div
        data-marked={(first && scene.editing === "marked") || undefined}
        className={cn(
          "design-card relative outline-2 outline-offset-3",
          picked && !scene.open ? "outline-accent" : "outline-transparent",
        )}
      >
        <PostCanvas
          spec={spec}
          copy={{ ...bunCopies[0]!, headline: text }}
          brand={BRAND}
          language={pagarTamm}
          width={size.width}
          height={size.height}
          formatId={size.id}
        />
        {first && scene.editing !== "no" ? (
          <EditorOverlay
            rects={{ headline }}
            selected={["headline"]}
            width={size.width}
            height={size.height}
            guides={[]}
            gaps={[]}
            textSelected
            onHandleDown={nothing}
            onGapSet={nothing}
          />
        ) : null}
        {first && scene.pointer ? (
          <span
            className="posts-pointer"
            style={{ left: `${scene.pointer.x}%`, top: `${scene.pointer.y}%` }}
          >
            <MousePointer2 className="size-6" />
          </span>
        ) : null}
      </div>
      <span className="text-caption flex items-center gap-1.5 px-0.5">
        {picked ? <Check className="text-accent size-3.5 shrink-0" /> : null}
        <span
          className={cn(
            "truncate",
            picked ? "text-fg font-medium" : "text-fg-muted",
          )}
        >
          {spec.name}
        </span>
      </span>
    </div>
  );
}
