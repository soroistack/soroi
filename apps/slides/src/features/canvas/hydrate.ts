import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { SceneElement } from "~/features/decks/scene";
import {
  CaptureUpdateAction,
  convertToExcalidrawElements,
  FONT_FAMILY,
  newElementWith,
  restoreElements,
} from "@excalidraw/excalidraw";
import { isSkeleton } from "~/features/decks/scene";

const FONT_NAMES = new Map(
  Object.entries(FONT_FAMILY).map(([name, id]) => [id, name]),
);

/**
 * Text measured before its font loaded is too narrow, and the canvas cuts it off.
 * Measures all text again once the fonts are in. A changed size gets a new version, so it is saved.
 */
export async function remeasureText(api: ExcalidrawImperativeAPI) {
  const texts = api
    .getSceneElements()
    .filter((element) => element.type === "text");
  await Promise.all(
    texts.map((text) =>
      document.fonts.load(
        `20px "${FONT_NAMES.get(text.fontFamily) ?? "Excalifont"}"`,
        text.text,
      ),
    ),
  );
  const elements = api.getSceneElementsIncludingDeleted();
  const measured = new Map(
    restoreElements(elements, null, {
      refreshDimensions: true,
      repairBindings: true,
    }).map((element) => [element.id, element]),
  );
  let changed = false;
  const next = elements.map((element) => {
    const fresh = measured.get(element.id);
    if (element.type !== "text" || element.isDeleted || fresh?.type !== "text")
      return element;
    if (
      Math.abs(fresh.width - element.width) < 0.5 &&
      Math.abs(fresh.height - element.height) < 0.5
    )
      return element;
    changed = true;
    return newElementWith(element, {
      x: fresh.x,
      y: fresh.y,
      width: fresh.width,
      height: fresh.height,
      text: fresh.text,
    });
  });
  if (changed)
    api.updateScene({
      elements: next,
      captureUpdate: CaptureUpdateAction.NEVER,
    });
}

/**
 * Turns the skeletons an agent wrote over MCP into full Excalidraw elements. Only the browser
 * can do it, because it measures the text. Each element keeps its id, version, index and frame,
 * so every open editor makes the same element and the next save stores it on the server.
 */
export function hydrateSkeletons(
  elements: SceneElement[],
): ExcalidrawElement[] {
  const skeletons = elements.filter(
    (element) => isSkeleton(element) && !element.isDeleted,
  );
  if (skeletons.length === 0) return elements as unknown as ExcalidrawElement[];
  const source = new Map(skeletons.map((element) => [element.id, element]));
  const converted = convertToExcalidrawElements(
    skeletons as unknown as ExcalidrawElementSkeleton[],
    { regenerateIds: false },
  );
  const labels = new Map<string, string>();
  const made = converted.map((element) => {
    const from = source.get(element.id);
    if (from) {
      return {
        ...element,
        index: from.index,
        version: from.version ?? 1,
        frameId: from.frameId ?? null,
        updated: from.updated ?? Date.now(),
      };
    }
    // A label Excalidraw made for a shape or an arrow. Its id comes from the container,
    // so two editors that convert the same skeleton make the same label.
    const container =
      "containerId" in element && element.containerId
        ? source.get(element.containerId)
        : undefined;
    if (!container) return element;
    const id = `${container.id}-label`;
    labels.set(element.id, id);
    return {
      ...element,
      id,
      index: `${container.index ?? "a0"}V`,
      version: container.version ?? 1,
      frameId: container.frameId ?? null,
    };
  });
  const fixed = made.map((element) =>
    element.boundElements?.some((bound) => labels.has(bound.id))
      ? {
          ...element,
          boundElements: element.boundElements.map((bound) => ({
            ...bound,
            id: labels.get(bound.id) ?? bound.id,
          })),
        }
      : element,
  );
  const byId = new Map(fixed.map((element) => [element.id, element]));
  const out: ExcalidrawElement[] = [];
  for (const element of elements) {
    const full = byId.get(element.id);
    if (full) {
      out.push(full as ExcalidrawElement);
      const label = byId.get(`${element.id}-label`);
      if (label) out.push(label as ExcalidrawElement);
    } else if (!source.has(element.id)) {
      out.push(element as unknown as ExcalidrawElement);
    }
  }
  return out;
}
