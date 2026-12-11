import type { DocNode } from "~/features/documents/doc";
import type { LoadedImage } from "~/features/documents/docx-export";
import type { PageSize } from "~/features/documents/page-setup";
import { Packer } from "docx";
import { documentTitle } from "~/features/documents/document-cache";
import { docToDocx } from "~/features/documents/docx-export";

const WORD_TYPES: Record<string, LoadedImage["type"]> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
};

// Word reads PNG, JPEG and GIF. WebP and AVIF are drawn on a canvas and saved as PNG.
async function loadImage(src: string): Promise<LoadedImage | null> {
  const response = await fetch(src);
  if (!response.ok) return null;
  const blob = await response.blob();
  const bitmap = await createImageBitmap(blob);
  const { width, height } = bitmap;
  const type = WORD_TYPES[blob.type];
  if (type) {
    bitmap.close();
    return {
      data: new Uint8Array(await blob.arrayBuffer()),
      type,
      width,
      height,
    };
  }
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  bitmap.close();
  const png = await canvas.convertToBlob({ type: "image/png" });
  return {
    data: new Uint8Array(await png.arrayBuffer()),
    type: "png",
    width,
    height,
  };
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Builds the .docx in the browser. Its name is the document title. */
export async function buildDocx(input: {
  title: string;
  body: DocNode;
  pageSize: PageSize;
}) {
  const title = documentTitle(input.title);
  const word = await docToDocx(input.body, {
    title,
    pageSize: input.pageSize,
    loadImage,
  });
  // Characters that Windows and macOS refuse in file names are dropped.
  const name = `${title
    .replace(/[\\/:*?"<>|]+/g, "")
    .replace(/\s+/g, " ")
    .trim()}.docx`;
  return { title, name, blob: await Packer.toBlob(word) };
}

export async function downloadDocx(input: {
  title: string;
  body: DocNode;
  pageSize: PageSize;
}) {
  const { blob, name } = await buildDocx(input);
  save(blob, name);
}
