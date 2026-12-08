// The deck's scene, shared by the editor, the presenter, the server and the MCP tools.
// Elements are Excalidraw elements. The server reads only the fields below and keeps the rest as they are.

export type SceneElement = {
  id: string;
  type: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  version?: number;
  versionNonce?: number;
  seed?: number;
  isDeleted?: boolean;
  index?: string | null;
  frameId?: string | null;
  containerId?: string | null;
  name?: string | null;
  text?: string;
  updated?: number;
  [key: string]: unknown;
};

export type DeckFile = { id: string; mimeType: string; dataURL: string };

export const SLIDE_WIDTH = 1920;
export const SLIDE_HEIGHT = 1080;
export const SLIDE_GAP = 240;

export const MAX_SCENE_BYTES = 8_000_000;
export const MAX_FILE_BYTES = 6_000_000;

const ID_CHARS =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_-";

// Element ids like Excalidraw's own: 21 random URL-safe characters.
export function elementId() {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes, (byte) => ID_CHARS[byte & 63]).join("");
}

export function nonce() {
  return crypto.getRandomValues(new Uint32Array(1))[0]! >>> 1;
}

// A complete Excalidraw frame, so a slide can be added without Excalidraw's code.
export function newFrame(input: {
  x: number;
  y: number;
  name: string;
  index: string;
}): SceneElement {
  return {
    id: elementId(),
    type: "frame",
    x: input.x,
    y: input.y,
    width: SLIDE_WIDTH,
    height: SLIDE_HEIGHT,
    angle: 0,
    strokeColor: "#bbb",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 2,
    strokeStyle: "solid",
    roughness: 0,
    opacity: 100,
    groupIds: [],
    frameId: null,
    index: input.index,
    roundness: null,
    seed: nonce(),
    version: 1,
    versionNonce: nonce(),
    isDeleted: false,
    boundElements: null,
    updated: Date.now(),
    link: null,
    locked: false,
    name: input.name,
  };
}

// A new version of an element, which every open editor takes as newer than its own.
export function bump(element: SceneElement): SceneElement {
  return {
    ...element,
    version: (element.version ?? 0) + 1,
    versionNonce: nonce(),
    updated: Date.now(),
  };
}

export function tombstone(element: SceneElement): SceneElement {
  return { ...bump(element), isDeleted: true };
}

// The highest index in the scene, so new elements can draw on top.
export function lastIndex(elements: SceneElement[]) {
  let last: string | null = null;
  for (const element of elements) {
    if (element.index && (last === null || element.index > last))
      last = element.index;
  }
  return last;
}

// Deleted elements stay a week, so an editor that was offline still learns about the delete.
const TOMBSTONE_MS = 7 * 24 * 60 * 60 * 1000;

// An element the agent wrote over MCP. The browser turns it into a full element (it has no seed yet).
export function isSkeleton(element: SceneElement) {
  return typeof element.seed !== "number";
}

function wins(incoming: SceneElement, current: SceneElement) {
  const a = incoming.version ?? 0;
  const b = current.version ?? 0;
  if (isSkeleton(current) && !isSkeleton(incoming)) return a >= b;
  if (a !== b) return a > b;
  // Excalidraw's own rule for two edits of the same version: the lower nonce wins.
  return (incoming.versionNonce ?? 0) < (current.versionNonce ?? 0);
}

function byIndex(a: SceneElement, b: SceneElement) {
  const x = a.index ?? "";
  const y = b.index ?? "";
  return x < y ? -1 : x > y ? 1 : 0;
}

// Merges the elements of one save into the stored scene, element by element, like Excalidraw's collab mode.
export function mergeElements(
  stored: SceneElement[],
  incoming: SceneElement[],
  now = Date.now(),
) {
  const byId = new Map(stored.map((element) => [element.id, element]));
  for (const element of incoming) {
    const current = byId.get(element.id);
    if (!current || wins(element, current)) byId.set(element.id, element);
  }
  return [...byId.values()]
    .filter(
      (element) =>
        !element.isDeleted || now - (element.updated ?? now) < TOMBSTONE_MS,
    )
    .sort(byIndex);
}

export function liveElements(elements: SceneElement[]) {
  return elements.filter((element) => !element.isDeleted);
}

// The frames of the scene in slide order. Frames missing from `order` follow, top to bottom, left to right.
export function slideFrames(elements: SceneElement[], order: string[]) {
  const rank = new Map(order.map((id, at) => [id, at]));
  return liveElements(elements)
    .filter((element) => element.type === "frame")
    .sort((a, b) => {
      const ra = rank.get(a.id) ?? Infinity;
      const rb = rank.get(b.id) ?? Infinity;
      if (ra !== rb) return ra - rb;
      return a.y - b.y || a.x - b.x;
    });
}

export function slideOrder(elements: SceneElement[], order: string[]) {
  return slideFrames(elements, order).map((frame) => frame.id);
}

// The elements on one slide: the frame's children and the labels bound to them.
export function slideElements(elements: SceneElement[], frameId: string) {
  const live = liveElements(elements);
  const inFrame = new Set(
    live
      .filter((element) => element.frameId === frameId)
      .map((element) => element.id),
  );
  return live.filter(
    (element) =>
      inFrame.has(element.id) ||
      (element.containerId != null && inFrame.has(element.containerId)),
  );
}

// Where a new slide goes: right of the right-most slide, on the first slide's row.
export function nextSlidePosition(elements: SceneElement[]) {
  const frames = liveElements(elements).filter(
    (element) => element.type === "frame",
  );
  if (frames.length === 0) return { x: 0, y: 0 };
  const right = Math.max(
    ...frames.map((frame) => frame.x + (frame.width ?? SLIDE_WIDTH)),
  );
  const top = Math.min(...frames.map((frame) => frame.y));
  return { x: right + SLIDE_GAP, y: top };
}

// Plain text of the deck, for search: slide names, then every text.
export function sceneText(elements: SceneElement[]) {
  const live = liveElements(elements);
  return [
    ...live.filter((element) => element.type === "frame").map((f) => f.name),
    ...live.map((element) => element.text),
    // Labels of shapes an agent wrote. The browser turns them into text elements later.
    ...live.map(
      (element) => (element.label as { text?: string } | undefined)?.text,
    ),
  ]
    .filter((value): value is string => typeof value === "string" && !!value)
    .join("\n")
    .slice(0, 100_000);
}

export function deckTitle(title: string) {
  return title.trim() || "Untitled deck";
}
