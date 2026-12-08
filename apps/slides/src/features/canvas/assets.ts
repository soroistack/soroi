// Excalidraw loads its fonts from this path first and from a CDN only as a fallback.
// `scripts/copy-fonts.mjs` copies them to public/fonts.
declare global {
  interface Window {
    EXCALIDRAW_ASSET_PATH?: string | string[];
  }
}

export function serveAssetsLocally() {
  window.EXCALIDRAW_ASSET_PATH = "/";
}
