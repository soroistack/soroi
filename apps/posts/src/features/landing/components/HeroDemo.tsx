import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { FileArchive } from "lucide-react";
import { ExportStage } from "~/features/export/components/ExportStage";
import { HeroCanvas } from "~/features/landing/components/HeroCanvas";
import { HeroSizes } from "~/features/landing/components/HeroSizes";
import { BRAND, pagarTamm } from "~/features/landing/demo-posts";
import { heroFrames } from "~/features/landing/hero-script";
import { useBunZip, ZIP_NAME } from "~/features/landing/use-bun-zip";

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const zip = useBunZip();
  const film = useFrames({
    frames: heroFrames,
    still: heroFrames.length - 1,
    loop: false,
    stage,
  });
  const { scene } = heroFrames[film.index]!;
  const out = scene.sizes > 0;
  return (
    <TrailHero
      title={
        <>
          Get every size from <TrailWord>one post</TrailWord>
        </>
      }
      lead="Put it together on an open canvas, in the look of your brand. Then download it for Instagram, Facebook and Google Ads in one zip."
      signInHref={signInHref}
      shown={["hub", out && "sizes", scene.zipped && "zip"].filter(
        (id) => id !== false,
      )}
    >
      <div ref={stage} className="posts-desk">
        <div
          id="hub"
          data-sheet="hub"
          role="img"
          aria-label="A post for a bakery is made on the canvas: a headline, a cream bun of boxes and circles, and a button. Each part snaps into place, in every size at once."
          className="posts-hub"
        >
          <div inert>
            <HeroCanvas scene={scene} />
          </div>
          <span data-link="sizes" className="posts-exit" />
        </div>
        <div
          data-sheet="sizes"
          data-out={out || undefined}
          inert={!out}
          className="trail-sheet"
        >
          <HeroSizes
            count={scene.sizes}
            placed={scene.placed}
            pressed={scene.pressed}
            busy={zip.busy}
            onDownload={() => void zip.save()}
          />
        </div>
        <div
          data-sheet="zip"
          data-out={scene.zipped || undefined}
          inert={!scene.zipped}
          className="trail-sheet posts-zip"
        >
          <button
            type="button"
            disabled={zip.busy}
            onClick={() => void zip.save()}
            className="design-card bg-surface hover:bg-raised flex w-full cursor-pointer items-center gap-4 p-4 text-left transition-colors duration-150"
          >
            <FileArchive className="text-accent size-8 shrink-0" />
            <span className="flex flex-col">
              <span className="font-medium">{ZIP_NAME}</span>
              <span className="text-fg-muted text-sm">
                A folder for each channel
              </span>
            </span>
          </button>
        </div>
      </div>
      <TrailReplay film={film} again="Bake it again" />
      <ExportStage
        items={zip.items}
        brand={BRAND}
        language={pagarTamm}
        nodes={zip.nodes.current}
      />
    </TrailHero>
  );
}
