import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { SceneElement } from "~/features/decks/scene";
import { convertToExcalidrawElements } from "@excalidraw/excalidraw";
import { isSkeleton } from "~/features/decks/scene";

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
