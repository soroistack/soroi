import type { CSSProperties } from "react";
import type { HeroScene } from "~/features/landing/hero-script";
import { MousePointer2 } from "lucide-react";
import { EditorOverlay } from "~/features/designs/components/EditorOverlay";
import { PostCanvas } from "~/features/designs/components/PostCanvas";
import { formatById } from "~/features/export/formats";
import { BRAND, bunOnCanvas, pagarTamm } from "~/features/landing/demo-posts";
import { HEADLINE } from "~/features/landing/hero-script";

const nothing = () => undefined;
const size = formatById(bunOnCanvas.base);

// The app's canvas with its selection, guides and gaps, played by the scene.
export function HeroCanvas({ scene }: { scene: HeroScene }) {
  const spec = {
    ...bunOnCanvas,
    nodes: bunOnCanvas.nodes.map((node) => ({
      ...node,
      ...scene.at[node.id],
      hidden: !scene.shown.includes(node.id),
      ...(node.id === "headline"
        ? { text: HEADLINE.slice(0, scene.typed) }
        : {}),
    })),
  };
  return (
    <div
      className="posts-film design-card relative"
      style={{ "--travel": `${scene.travel}ms` } as CSSProperties}
    >
      <PostCanvas
        spec={spec}
        copy={null}
        brand={BRAND}
        language={pagarTamm}
        width={size.width}
        height={size.height}
        formatId={size.id}
      />
      <EditorOverlay
        rects={Object.fromEntries(spec.nodes.map((node) => [node.id, node]))}
        selected={scene.selected}
        width={size.width}
        height={size.height}
        guides={scene.guides}
        gaps={scene.gaps.map((gap) => ({ gap, editable: false }))}
        textSelected={
          scene.selected[0] === "headline" || scene.selected[0] === "body"
        }
        onHandleDown={nothing}
        onGapSet={nothing}
      />
      {scene.pointer ? (
        <span
          className="posts-pointer"
          style={{
            left: `${(scene.pointer.x / size.width) * 100}%`,
            top: `${(scene.pointer.y / size.height) * 100}%`,
          }}
        >
          <MousePointer2 className="size-6" />
        </span>
      ) : null}
    </div>
  );
}
