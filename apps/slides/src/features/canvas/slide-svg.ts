import type {
  ExcalidrawElement,
  ExcalidrawFrameLikeElement,
  NonDeletedExcalidrawElement,
} from "@excalidraw/excalidraw/element/types";
import type { BinaryFiles } from "@excalidraw/excalidraw/types";
import type { DeckFile, SceneElement } from "~/features/decks/scene";
import { exportToSvg } from "@excalidraw/excalidraw";
import { slideElements } from "~/features/decks/scene";

export type Slide = { frame: ExcalidrawElement; elements: ExcalidrawElement[] };

// Slides stay white in dark mode, like paper.
export const SLIDE_BACKGROUND = "#ffffff";

export function toBinaryFiles(files: DeckFile[]): BinaryFiles {
  return Object.fromEntries(
    files.map((file) => [
      file.id,
      {
        id: file.id,
        mimeType: file.mimeType,
        dataURL: file.dataURL,
        created: 0,
      },
    ]),
  ) as unknown as BinaryFiles;
}

export function slidesOf(
  elements: readonly ExcalidrawElement[],
  frames: readonly ExcalidrawElement[],
): Slide[] {
  const scene = elements as unknown as SceneElement[];
  return frames.map((frame) => ({
    frame,
    elements: slideElements(scene, frame.id) as unknown as ExcalidrawElement[],
  }));
}

// A change key for one slide: it changes whenever the frame or anything on it changes.
export function slideKey(slide: Slide) {
  let key = `${slide.frame.id}:${slide.frame.version}:${slide.frame.width}x${slide.frame.height}`;
  for (const element of slide.elements)
    key += `|${element.id}:${element.version}`;
  return key;
}

/** One slide as an SVG, cut to its frame, without the frame's border and name. */
export async function renderSlide(slide: Slide, files: BinaryFiles) {
  const svg = await exportToSvg({
    elements: [slide.frame, ...slide.elements] as NonDeletedExcalidrawElement[],
    appState: {
      exportBackground: true,
      viewBackgroundColor: SLIDE_BACKGROUND,
      exportWithDarkMode: false,
      exportEmbedScene: false,
    },
    files,
    exportPadding: 0,
    exportingFrame: slide.frame as ExcalidrawFrameLikeElement,
  });
  svg.removeAttribute("width");
  svg.removeAttribute("height");
  svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
  return svg.outerHTML;
}
