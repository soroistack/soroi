import type { DocNode } from "~/features/doc/doc";
import type { Refs } from "~/features/doc/html";
import { Image } from "react-native";
import { docImages } from "~/features/doc/doc";
import { imageText } from "~/features/doc/html";
import { imageSrc, imageUri } from "~/features/store/images";

export type Size = { width: number; height: number };

const MAX_HEIGHT = 480;

/** The size an image shows at in a column of `width`, keeping its shape. */
export function fit(natural: Size, width: number): Size {
  const ratio = natural.width > 0 ? natural.height / natural.width : 0.75;
  const shown = Math.min(width, natural.width || width);
  const height = Math.min(Math.round(shown * ratio), MAX_HEIGHT);
  return { width: Math.round(height / ratio), height };
}

/** Reads the natural size of every image in the doc. Images that fail to load get 4:3. */
export async function imageSizes(doc: DocNode, base: string | null) {
  const sizes = new Map<string, Size>();
  await Promise.all(
    docImages(doc).map(async (src) => {
      try {
        const { width, height } = await Image.getSize(imageUri(src, base));
        sizes.set(src, { width, height });
      } catch {
        sizes.set(src, { width: 4, height: 3 });
      }
    }),
  );
  return sizes;
}

export function editorRefs(
  doc: DocNode,
  titles: Map<string, string>,
  sizes: Map<string, Size>,
  base: string | null,
  width: number,
): Refs {
  return {
    title: (id) => titles.get(id) ?? "",
    uri: (src) => imageUri(src, base),
    src: (uri) => imageSrc(uri, base),
    size: (src) => fit(sizes.get(src) ?? { width: 4, height: 3 }, width),
    image: imageText(doc),
  };
}
