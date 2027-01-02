import type { CopyInput } from "~/features/copies/copy";
import type { ExportItem } from "~/features/export/export-item";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";
import { exportItems } from "~/features/export/export-item";
import { FORMATS } from "~/features/export/formats";
import { bunDesign } from "~/features/landing/demo-posts";

export const ZIP_NAME = "cream-buns.zip";

// The app's export, for the bun post: every size as a PNG file, in one zip.
export function useBunZip(copy: CopyInput) {
  const [items, setItems] = useState<ExportItem[]>([]);
  const nodes = useRef(new Map<string, HTMLDivElement>());

  async function save() {
    const next = exportItems({
      slug: "cream-buns",
      spec: bunDesign,
      copies: [copy],
      formats: FORMATS,
      folders: true,
    });
    flushSync(() => setItems(next));
    try {
      const { download, renderAll, zipFiles } =
        await import("~/features/export/render-png");
      const files = await renderAll(
        next.map((item) => ({
          node: nodes.current.get(item.key)!,
          width: item.format.width,
          height: item.format.height,
          fileName: item.fileName,
          spec: item.spec,
        })),
      );
      download(await zipFiles(files), ZIP_NAME);
    } catch (error) {
      console.error(error);
      toast.error("The export failed. Try again.");
    } finally {
      setItems([]);
    }
  }

  return { items, nodes, save, busy: items.length > 0 };
}
