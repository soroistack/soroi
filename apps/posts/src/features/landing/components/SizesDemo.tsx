import type { Channel } from "~/features/export/formats";
import { useState } from "react";
import { Button, inputClasses } from "@soroi/ui";
import { Download } from "lucide-react";
import { COPY_LIMITS } from "~/features/copies/copy";
import { PostCanvas } from "~/features/designs/components/PostCanvas";
import { ExportStage } from "~/features/export/components/ExportStage";
import { CHANNELS, FORMATS } from "~/features/export/formats";
import {
  BRAND,
  bunCopies,
  bunDesign,
  pagarTamm,
} from "~/features/landing/demo-posts";
import { useBunZip } from "~/features/landing/use-bun-zip";

const channels = Object.keys(CHANNELS) as Channel[];

export function SizesDemo() {
  const [copy, setCopy] = useState(bunCopies[0]!);
  const zip = useBunZip(copy);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <label className="flex grow flex-col gap-1.5">
          <span className="text-sm font-medium">Headline</span>
          <textarea
            rows={2}
            maxLength={COPY_LIMITS.headline}
            value={copy.headline}
            onChange={(event) =>
              setCopy({ ...copy, headline: event.target.value })
            }
            className={`${inputClasses} resize-none py-2`}
          />
        </label>
        <Button
          variant="primary"
          loading={zip.busy}
          onClick={() => void zip.save()}
        >
          <Download />
          Download all ({FORMATS.length} PNG, zip)
        </Button>
      </div>
      <div className="posts-channels">
        {channels.map((channel) => (
          <section key={channel} className="flex min-w-0 flex-col gap-3">
            <h3 className="text-sm font-semibold">{CHANNELS[channel]}</h3>
            <ul className="posts-sizes">
              {FORMATS.filter((format) => format.channel === channel).map(
                (format) => (
                  <li
                    key={format.id}
                    data-out
                    data-long={format.width / format.height > 3 || undefined}
                    className="posts-size flex flex-col gap-1.5"
                    style={{ flexGrow: format.width / format.height }}
                  >
                    <PostCanvas
                      spec={bunDesign}
                      copy={copy}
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
      <ExportStage
        items={zip.items}
        brand={BRAND}
        language={pagarTamm}
        nodes={zip.nodes.current}
      />
    </div>
  );
}
