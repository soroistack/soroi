import type { DocNode } from "~/features/documents/doc";
import { generateJSON } from "@tiptap/core";
import mammoth from "mammoth";
import { documentExtensions } from "~/features/documents/editor-extensions";
import { uploadImage } from "~/features/files/upload-image";

// Word styles that mammoth does not map by itself.
const STYLE_MAP = [
  "br[type='page'] => hr.page-break",
  "p[style-name='Title'] => h1:fresh",
  "p[style-name='Subtitle'] => h2:fresh",
];

function dropEmptyImages(node: DocNode): DocNode {
  if (!node.content) return node;
  return {
    ...node,
    content: node.content
      .filter((child) => child.type !== "image" || Boolean(child.attrs?.src))
      .map(dropEmptyImages),
  };
}

/** Reads a .docx in the browser. Images are uploaded; ones the app cannot store are left out. */
export async function importDocx(file: File, saveImage = uploadImage) {
  const result = await mammoth.convertToHtml(
    { arrayBuffer: await file.arrayBuffer() },
    {
      styleMap: STYLE_MAP,
      convertImage: mammoth.images.imgElement(async (image) => {
        const bytes = await image.readAsArrayBuffer();
        const upload = new File([bytes], "image", { type: image.contentType });
        // Word also embeds EMF and WMF drawings, which browsers cannot show.
        const src = await saveImage(upload).catch(() => "");
        return { src };
      }),
    },
  );
  const body = dropEmptyImages(
    generateJSON(result.value, documentExtensions()) as DocNode,
  );
  return { title: file.name.replace(/\.docx$/i, "").slice(0, 200), body };
}
