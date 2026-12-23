import type { PDFDocumentProxy, PDFPageProxy, PageViewport } from "pdfjs-dist";

// pdf.js runs only in the browser and loads on first use, so the server render and the list page
// never carry it.

type Pdfjs = typeof import("pdfjs-dist");

let loaded: Promise<Pdfjs> | null = null;

export function pdfjs() {
  loaded ??= Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]).then(([lib, worker]) => {
    lib.GlobalWorkerOptions.workerSrc = worker.default;
    return lib;
  });
  return loaded;
}

const ASSETS = {
  cMapUrl: "/pdfjs/cmaps/",
  cMapPacked: true,
  standardFontDataUrl: "/pdfjs/standard_fonts/",
  wasmUrl: "/pdfjs/wasm/",
  iccUrl: "/pdfjs/iccs/",
};

/** Opens a PDF of this app by URL. pdf.js asks for byte ranges, so page 1 shows early. */
export async function openPdfUrl(url: string) {
  const lib = await pdfjs();
  return lib.getDocument({ url, ...ASSETS }).promise;
}

/** Opens PDF bytes, like a file from the computer. pdf.js gets a copy, as it takes over the buffer. */
export async function openPdfBytes(bytes: ArrayBuffer) {
  const lib = await pdfjs();
  return lib.getDocument({
    data: new Uint8Array(bytes.slice(0)),
    ...ASSETS,
  }).promise;
}

export type { PDFDocumentProxy, PDFPageProxy, PageViewport };

export function viewportOf(
  page: PDFPageProxy,
  scale: number,
  extraRotation: number,
) {
  return page.getViewport({
    scale,
    rotation: (((page.rotate + extraRotation) % 360) + 360) % 360,
  });
}

/**
 * Draws a page into the canvas at the screen's pixel density. Form fields are left out of the
 * picture, because the editor shows them as inputs on top.
 */
export async function renderPage(
  page: PDFPageProxy,
  canvas: HTMLCanvasElement,
  viewport: PageViewport,
) {
  const lib = await pdfjs();
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(viewport.width * ratio);
  canvas.height = Math.floor(viewport.height * ratio);
  const task = page.render({
    canvas,
    viewport,
    transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
    annotationMode: lib.AnnotationMode.ENABLE_FORMS,
  });
  return task;
}
