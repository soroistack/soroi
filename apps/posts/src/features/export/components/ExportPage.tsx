import type { ExportItem } from "~/features/export/export-item";
import type { Format } from "~/features/export/formats";
import { useRef, useState } from "react";
import { Button, buttonVariants, cn } from "@soroi/ui";
import { Link, useParams } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { flushSync } from "react-dom";
import { toast } from "sonner";
import { ExportStage } from "~/features/export/components/ExportStage";
import { ExportTile } from "~/features/export/components/ExportTile";
import { UtmLinks } from "~/features/export/components/UtmLinks";
import { exportItems } from "~/features/export/export-item";
import { CHANNELS, FORMATS } from "~/features/export/formats";
import { download, renderAll, zipFiles } from "~/features/export/render-png";
import { campaignSlug } from "~/features/export/utm";
import { usePost } from "~/features/posts/use-post";

export function ExportPage() {
  const { postId } = useParams({ from: "/_app/p/$postId" });
  const { data } = usePost(postId);
  const { post, designs, copies } = data;
  const [allCopies, setAllCopies] = useState(false);
  const [stage, setStage] = useState<ExportItem[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const nodes = useRef(new Map<string, HTMLDivElement>());

  const design =
    designs.find((item) => item.id === post.pickedDesignId) ??
    designs[0] ??
    null;
  const shownCopy =
    copies.find((item) => item.id === post.pickedCopyId) ?? copies[0] ?? null;
  if (!design) {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col items-start gap-3 px-4 py-10 sm:px-8">
        <p className="font-medium">Pick a design first</p>
        <Link
          to="/p/$postId"
          params={{ postId }}
          className={buttonVariants({ variant: "secondary" })}
        >
          Go to designs
        </Link>
      </div>
    );
  }
  const slug = campaignSlug(post.title);
  const exported = allCopies ? copies : shownCopy ? [shownCopy] : [];

  // Renders the canvases at their real size off screen, then turns them into PNG files.
  async function run(key: string, formats: Format[], asZip: boolean) {
    if (!design) return;
    const items = exportItems({
      slug,
      spec: design.spec,
      copies: exported,
      formats,
      folders: asZip,
    });
    setBusy(key);
    flushSync(() => setStage(items));
    try {
      const files = await renderAll(
        items.map((item) => ({
          node: nodes.current.get(item.key)!,
          width: item.format.width,
          height: item.format.height,
          fileName: item.fileName,
          spec: item.spec,
        })),
      );
      if (!asZip && files[0]) download(files[0].blob, files[0].fileName);
      else download(await zipFiles(files), `${slug}.zip`);
    } catch (error) {
      console.error(error);
      toast.error("The export failed. Try again.");
    } finally {
      setStage([]);
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-6 sm:px-8">
      <div className="rounded-panel border-line bg-surface flex flex-wrap items-center justify-between gap-4 border p-4">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium">
            “{design.spec.name}” in {FORMATS.length} sizes
            {post.pickedDesignId
              ? ""
              : " (no design picked, showing the first)"}
          </p>
          {copies.length > 1 ? (
            <div
              role="radiogroup"
              aria-label="Copies to export"
              className="text-caption flex gap-3"
            >
              {[
                { value: false, label: "Picked copy" },
                { value: true, label: `All ${copies.length} copies` },
              ].map((option) => (
                <label
                  key={option.label}
                  className="flex cursor-pointer items-center gap-1.5"
                >
                  <input
                    type="radio"
                    name="copies"
                    checked={allCopies === option.value}
                    onChange={() => setAllCopies(option.value)}
                    className="accent-accent"
                  />
                  {option.label}
                </label>
              ))}
            </div>
          ) : null}
        </div>
        <Button
          variant="primary"
          loading={busy === "all"}
          disabled={Boolean(busy) || exported.length === 0}
          onClick={() => void run("all", FORMATS, true)}
        >
          <Download />
          Download all ({FORMATS.length * exported.length} PNG, zip)
        </Button>
      </div>

      {(Object.keys(CHANNELS) as (keyof typeof CHANNELS)[]).map((channel) => (
        <section key={channel} className="flex flex-col gap-4">
          <h2 className="text-sm font-semibold">{CHANNELS[channel]}</h2>
          <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FORMATS.filter((format) => format.channel === channel).map(
              (format) => (
                <li key={format.id}>
                  <ExportTile
                    spec={design.spec}
                    copy={shownCopy}
                    brand={post.brand}
                    language={data.language}
                    format={format}
                    busy={busy === format.id}
                    disabled={Boolean(busy) || exported.length === 0}
                    onDownload={() =>
                      void run(format.id, [format], exported.length > 1)
                    }
                  />
                </li>
              ),
            )}
          </ul>
        </section>
      ))}

      <UtmLinks link={post.link} title={post.title} />
      <p
        className={cn("text-fg-subtle text-caption", !busy && "sr-only")}
        role="status"
      >
        {busy ? "Rendering PNG files…" : ""}
      </p>
      <ExportStage
        items={stage}
        brand={post.brand}
        language={data.language}
        nodes={nodes.current}
      />
    </div>
  );
}
