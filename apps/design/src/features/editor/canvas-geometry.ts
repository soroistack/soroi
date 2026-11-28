import type { Viewport } from "~/features/editor/editor-store";

// Converts between screen pixels and canvas (world) units. The canvas DOM is the source of
// truth for where auto layout put a layer, so these read it at event time, never in render.

export type Rect = { x: number; y: number; width: number; height: number };

export function clientToWorld(
  container: HTMLElement,
  viewport: Viewport,
  clientX: number,
  clientY: number,
) {
  const box = container.getBoundingClientRect();
  return {
    x: (clientX - box.left - viewport.x) / viewport.zoom,
    y: (clientY - box.top - viewport.y) / viewport.zoom,
  };
}

export function nodeElement(container: HTMLElement, id: string) {
  return container.querySelector<HTMLElement>(
    `[data-node-id="${CSS.escape(id)}"]`,
  );
}

export function worldRectOf(
  container: HTMLElement,
  viewport: Viewport,
  id: string,
): Rect | null {
  const element = nodeElement(container, id);
  if (!element) return null;
  const box = element.getBoundingClientRect();
  const origin = clientToWorld(container, viewport, box.left, box.top);
  return {
    ...origin,
    width: box.width / viewport.zoom,
    height: box.height / viewport.zoom,
  };
}

// Node ids under the pointer from the topmost (deepest) layer down. Instance parts are skipped,
// so a click inside an instance finds the instance.
export function nodeIdsAt(clientX: number, clientY: number) {
  const ids: string[] = [];
  for (const element of document.elementsFromPoint(clientX, clientY)) {
    const id = (element as HTMLElement).dataset?.nodeId;
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

// The chain of node ids from the top-level layer down to the one under `target`.
export function chainFromElement(target: Element, container: HTMLElement) {
  const chain: string[] = [];
  let current: Element | null = target;
  while (current && current !== container) {
    const id = (current as HTMLElement).dataset?.nodeId;
    if (id) chain.unshift(id);
    current = current.parentElement;
  }
  return chain;
}

export function fitViewport(
  rects: Rect[],
  width: number,
  height: number,
  padding = 80,
): Viewport {
  if (rects.length === 0) return { x: padding, y: padding, zoom: 1 };
  const left = Math.min(...rects.map((rect) => rect.x));
  const top = Math.min(...rects.map((rect) => rect.y));
  const right = Math.max(...rects.map((rect) => rect.x + rect.width));
  const bottom = Math.max(...rects.map((rect) => rect.y + rect.height));
  const zoom = Math.min(
    2,
    Math.max(
      0.05,
      Math.min(
        (width - padding * 2) / (right - left || 1),
        (height - padding * 2) / (bottom - top || 1),
      ),
    ),
  );
  return {
    zoom,
    x: (width - (right - left) * zoom) / 2 - left * zoom,
    y: (height - (bottom - top) * zoom) / 2 - top * zoom,
  };
}

export function zoomAt(
  viewport: Viewport,
  factor: number,
  screenX: number,
  screenY: number,
): Viewport {
  const zoom = Math.min(16, Math.max(0.05, viewport.zoom * factor));
  const scale = zoom / viewport.zoom;
  return {
    zoom,
    x: screenX - (screenX - viewport.x) * scale,
    y: screenY - (screenY - viewport.y) * scale,
  };
}
