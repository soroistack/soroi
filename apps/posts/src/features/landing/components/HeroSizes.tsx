import type { Channel } from "~/features/export/formats";
import { Button, cn } from "@soroi/ui";
import { Download } from "lucide-react";
import { PostCanvas } from "~/features/designs/components/PostCanvas";
import { CHANNELS, FORMATS } from "~/features/export/formats";
import {
  BRAND,
  bunCopies,
  bunDesign,
  pagarTamm,
} from "~/features/landing/demo-posts";

const channels = Object.keys(CHANNELS) as Channel[];

// Every export size of the bun post, by channel. The first `count` of them are out, and they
// show the elements that are in place on the canvas.
export function HeroSizes({
  count,
  placed,
  pressed,
  busy,
  onDownload,
}: {
  count: number;
  placed: string[];
  pressed: boolean;
  busy: boolean;
  onDownload: () => void;
}) {
  const spec = {
    ...bunDesign,
    nodes: bunDesign.nodes.map((node) => ({
      ...node,
      hidden: !placed.includes(node.id),
    })),
  };
  return (
    <div className="design-card bg-surface flex flex-col gap-6 p-4 sm:p-6">
      <div className="posts-channels">
        {channels.map((channel) => (
          <section key={channel} className="flex min-w-0 flex-col gap-3">
            <h2 className="text-sm font-semibold">{CHANNELS[channel]}</h2>
            <ul className="posts-sizes">
              {FORMATS.filter((format) => format.channel === channel).map(
                (format) => (
                  <li
                    key={format.id}
                    data-out={FORMATS.indexOf(format) < count || undefined}
                    data-long={format.width / format.height > 3 || undefined}
                    className="posts-size flex flex-col gap-1.5"
                    style={{ flexGrow: format.width / format.height }}
                  >
                    <PostCanvas
                      spec={spec}
                      copy={bunCopies[0]!}
                      brand={BRAND}
                      language={pagarTamm}
                      width={format.width}
                      height={format.height}
                      formatId={format.id}
                    />
                    <span className="text-fg-subtle text-2xs whitespace-nowrap tabular-nums max-sm:hidden">
                      {format.width}×{format.height}
                    </span>
                  </li>
                ),
              )}
            </ul>
          </section>
        ))}
      </div>
      <span data-link="zip" data-exit="down" className="self-end">
        <Button
          variant="primary"
          loading={busy}
          onClick={onDownload}
          className={cn("posts-download", pressed && "posts-pressed")}
        >
          <Download />
          Download all ({FORMATS.length} PNG, zip)
        </Button>
      </span>
    </div>
  );
}
