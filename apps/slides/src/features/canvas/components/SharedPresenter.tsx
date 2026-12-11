import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { DeckFile, SceneElement } from "~/features/decks/scene";
import { useMemo } from "react";
import { Presenter } from "~/features/canvas/components/Presenter";
import { hydrateSkeletons } from "~/features/canvas/hydrate";
import { slidesOf, toBinaryFiles } from "~/features/canvas/slide-svg";
import { slideFrames } from "~/features/decks/scene";

export default function SharedPresenter({
  elements,
  slideOrder,
  files,
}: {
  elements: SceneElement[];
  slideOrder: string[];
  files: DeckFile[];
}) {
  const slides = useMemo(() => {
    const full = hydrateSkeletons(elements);
    const frames = slideFrames(full as unknown as SceneElement[], slideOrder);
    return slidesOf(full, frames as unknown as ExcalidrawElement[]);
  }, [elements, slideOrder]);
  const binary = useMemo(() => toBinaryFiles(files), [files]);
  return <Presenter mode="inline" slides={slides} files={binary} />;
}
