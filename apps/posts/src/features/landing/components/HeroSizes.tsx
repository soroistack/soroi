import type { HeroScene } from "~/features/landing/hero-script";
import { FileArchive } from "lucide-react";
import { PostCanvas } from "~/features/designs/components/PostCanvas";
import { FORMATS } from "~/features/export/formats";
import {
  BRAND,
  bunCopies,
  bunDesign,
  pagarTamm,
} from "~/features/landing/demo-posts";
import { ZIP_NAME } from "~/features/landing/use-bun-zip";

const rows = [FORMATS.slice(0, 5), FORMATS.slice(5, 9), FORMATS.slice(9)];

export function HeroSizes({ scene }: { scene: HeroScene }) {
  return (
    <div
      data-sheet="sizes"
      data-out={scene.sizes > 0 || undefined}
      className="posts-all design-card bg-surface"
    >
      {rows.map((row) => (
        <div key={row[0]!.id} className="flex items-center gap-2">
          {row.map((format) => (
            <span
              key={format.id}
              data-out={FORMATS.indexOf(format) < scene.sizes || undefined}
              className="posts-size"
              style={{ flexGrow: format.width / format.height }}
            >
              <PostCanvas
                spec={bunDesign}
                copy={bunCopies[0]!}
                brand={BRAND}
                language={pagarTamm}
                width={format.width}
                height={format.height}
                formatId={format.id}
              />
            </span>
          ))}
          {row === rows.at(-1) ? (
            <span
              data-out={scene.zipped || undefined}
              className="posts-size posts-zip bg-accent text-accent-ink rounded-control text-caption font-medium"
            >
              <FileArchive className="size-4 shrink-0" />
              {ZIP_NAME}
            </span>
          ) : null}
        </div>
      ))}
    </div>
  );
}
