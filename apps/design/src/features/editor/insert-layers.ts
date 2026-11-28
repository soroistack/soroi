import type { DesignNode, Op } from "~/features/design/design";
import type { EditorStore } from "~/features/editor/editor-store";
import { childrenOf, newNodeId } from "~/features/design/tree";
import { contrastRatio } from "~/features/middleware/design-lint";

type NewLayer = Omit<
  DesignNode,
  "id" | "position" | "pageId" | "parentId" | "x" | "y"
>;

// Where a new layer goes: into the selected frame, else on the page in the middle of the view.
function insertTarget(
  store: EditorStore,
  size: { width: number; height: number },
  at?: { x: number; y: number },
) {
  const { doc, selection, pageId, viewport } = store.getState();
  const selected = doc.nodes.find((node) => node.id === selection[0]);
  const frame = !at && selected?.type === "frame" ? selected : null;
  if (frame) return { pageId: frame.pageId, parentId: frame.id, x: 16, y: 16 };
  const center = at ?? {
    x: (window.innerWidth / 2 - viewport.x) / viewport.zoom,
    y: (window.innerHeight / 2 - viewport.y) / viewport.zoom,
  };
  return {
    pageId,
    parentId: null,
    x: Math.round(center.x - size.width / 2),
    y: Math.round(center.y - size.height / 2),
  };
}

function createOp(
  store: EditorStore,
  layer: NewLayer,
  at?: { x: number; y: number },
) {
  const target = insertTarget(store, layer, at);
  const siblings = childrenOf(
    store.getState().doc.nodes,
    target.parentId,
    target.pageId,
  );
  const id = newNodeId();
  const op: Op = {
    op: "create",
    node: {
      ...layer,
      ...target,
      id,
      position: (siblings.at(-1)?.position ?? -1) + 1,
    },
  };
  return { op, id };
}

// Icons start in the darkest color token, so they match the text without a raw color.
function iconColor(store: EditorStore) {
  const colors = store
    .getState()
    .doc.tokens.filter((token) => token.kind === "color");
  const contrast = (value: unknown) =>
    contrastRatio(value as string, "#ffffff") ?? 0;
  const darkest = [...colors].sort(
    (a, b) => contrast(b.value) - contrast(a.value),
  )[0];
  return darkest ? `$${darkest.name}` : "#1f1b17";
}

export function insertIcon(store: EditorStore, name: string) {
  const { op, id } = createOp(store, {
    type: "icon",
    name,
    width: 24,
    height: 24,
    props: { icon: name, color: iconColor(store) },
  });
  store.apply([op], { select: [id] });
  store.set({ tool: "move" });
}

function naturalSize(url: string) {
  return new Promise<{ width: number; height: number }>((resolve) => {
    const image = new Image();
    image.onload = () =>
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => resolve({ width: 320, height: 240 });
    image.src = url;
  });
}

// Uploads the file, then places it at its own size, scaled down to at most 480 wide.
export async function insertImage(
  store: EditorStore,
  file: File,
  at?: { x: number; y: number },
) {
  try {
    const src = await store.upload(file);
    const natural = await naturalSize(src);
    const scale = Math.min(1, 480 / natural.width);
    const name = file.name.replace(/\.[a-z0-9]+$/i, "") || "Image";
    const { op, id } = createOp(
      store,
      {
        type: "image",
        name,
        width: Math.round(natural.width * scale),
        height: Math.round(natural.height * scale),
        props: { src, alt: "", fit: "cover" },
      },
      at,
    );
    store.apply([op], { select: [id] });
  } catch (error) {
    store.onError(
      error instanceof Error ? error.message : "The upload failed.",
    );
  }
}
