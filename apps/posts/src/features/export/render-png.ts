import type { DesignSpec } from "~/features/designs/spec";
import { zipSync } from "fflate";
import { domToBlob } from "modern-screenshot";
import { FONTS } from "~/features/designs/spec";

// Browser only. The export page renders each size at its real pixel size off screen, then this turns it into PNG.

// Every font in the weights designs use, so a fallback font never ends up in a PNG.
async function loadFonts() {
  const faces = Object.values(FONTS).flatMap((font) =>
    [400, 500, 700, 800].map((weight) => `${weight} 40px ${font.family}`),
  );
  await Promise.all(faces.map((face) => document.fonts.load(face)));
  await document.fonts.ready;
}

export async function renderPng(
  node: HTMLElement,
  width: number,
  height: number,
) {
  return domToBlob(node, {
    width,
    height,
    scale: 1,
    type: "image/png",
  });
}

export async function renderAll(
  items: {
    node: HTMLElement;
    width: number;
    height: number;
    fileName: string;
    spec: DesignSpec;
  }[],
) {
  await loadFonts();
  const files: { fileName: string; blob: Blob }[] = [];
  // One at a time: parallel renders of 1080x1920 canvases stall the tab.
  for (const item of items) {
    files.push({
      fileName: item.fileName,
      blob: await renderPng(item.node, item.width, item.height),
    });
  }
  return files;
}

export async function zipFiles(files: { fileName: string; blob: Blob }[]) {
  const entries: Record<string, [Uint8Array, { level: 0 }]> = {};
  for (const file of files) {
    // PNG data is compressed already, so the zip only stores it.
    entries[file.fileName] = [
      new Uint8Array(await file.blob.arrayBuffer()),
      { level: 0 },
    ];
  }
  const zipped = zipSync(entries);
  return new Blob([zipped.slice().buffer], { type: "application/zip" });
}

export function toBase64(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
