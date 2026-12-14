import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type {
  AppState,
  BinaryFiles,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";
import type { RefObject } from "react";
import type { SaveState } from "~/features/canvas/components/use-deck-sync";
import type { Slide } from "~/features/canvas/slide-svg";
import type { SceneElement } from "~/features/decks/scene";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CaptureUpdateAction,
  Excalidraw,
  MainMenu,
} from "@excalidraw/excalidraw";
import { generateKeyBetween } from "fractional-indexing";
import { FileDown, Play } from "lucide-react";
import { Presenter } from "~/features/canvas/components/Presenter";
import { SlidesPanel } from "~/features/canvas/components/SlidesPanel";
import { useColorScheme } from "~/features/canvas/components/use-color-scheme";
import { useDeckSync } from "~/features/canvas/components/use-deck-sync";
import { hydrateSkeletons, remeasureText } from "~/features/canvas/hydrate";
import { printSlides } from "~/features/canvas/print-slides";
import { SLIDE_BACKGROUND, slidesOf } from "~/features/canvas/slide-svg";
import {
  lastIndex,
  newFrame,
  nextSlidePosition,
  slideFrames,
} from "~/features/decks/scene";

import "@excalidraw/excalidraw/index.css";

export type EditorHandle = { present: () => void; print: () => void };

type Snapshot = {
  elements: readonly ExcalidrawElement[];
  files: BinaryFiles;
  active: string | null;
};

const PANEL_REFRESH_MS = 250;

// The frame the selection is in, so the panel can mark the slide being edited.
function activeFrame(
  elements: readonly ExcalidrawElement[],
  appState: AppState,
) {
  const selected = Object.keys(appState.selectedElementIds);
  for (const element of elements) {
    if (!selected.includes(element.id)) continue;
    if (element.type === "frame") return element.id;
    if (element.frameId) return element.frameId;
  }
  return null;
}

export default function SlideEditor({
  deck,
  title,
  handle,
  onSaveState,
  onSlides,
}: {
  deck: {
    id: string;
    elements: SceneElement[];
    slideOrder: string[];
    revision: number;
  };
  title: string;
  handle: RefObject<EditorHandle | null>;
  onSaveState: (state: SaveState) => void;
  onSlides: (count: number) => void;
}) {
  const theme = useColorScheme();
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [order, setOrder] = useState(deck.slideOrder);
  const [presenting, setPresenting] = useState<{
    slides: Slide[];
    files: BinaryFiles;
    start: number;
  } | null>(null);
  const initialElements = useMemo(() => hydrateSkeletons(deck.elements), []);
  const fileIds = useMemo(
    () => [
      ...new Set(
        deck.elements
          .filter((element) => !element.isDeleted && element.fileId)
          .map((element) => String(element.fileId)),
      ),
    ],
    [],
  );
  const [snapshot, setSnapshot] = useState<Snapshot>({
    elements: initialElements.filter((element) => !element.isDeleted),
    files: {},
    active: null,
  });
  const snapshotTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const orderRef = useRef(order);
  orderRef.current = order;
  const shown = useRef(false);
  // The slide last opened from the panel. A selection on the canvas wins over it.
  const [opened, setOpened] = useState<string | null>(null);
  const active = snapshot.active ?? opened;
  const titleRef = useRef(title);
  titleRef.current = title;

  const sync = useDeckSync({
    deckId: deck.id,
    revision: deck.revision,
    elements: deck.elements,
    fileIds,
    api,
    order,
    onOrder: setOrder,
    onSaved: onSlides,
  });

  useEffect(() => onSaveState(sync.state), [sync.state]);

  function currentSlides() {
    if (!api) return [];
    const elements = api.getSceneElements();
    return slidesOf(
      elements,
      slideFrames(
        elements as unknown as SceneElement[],
        orderRef.current,
      ) as unknown as ExcalidrawElement[],
    );
  }

  function present(from?: string | null) {
    if (!api) return;
    const slides = currentSlides();
    const at = slides.findIndex((slide) => slide.frame.id === from);
    setPresenting({ slides, files: api.getFiles(), start: Math.max(0, at) });
  }

  handle.current = {
    present: () => present(active),
    print: () => {
      if (api)
        void printSlides(currentSlides(), api.getFiles(), titleRef.current);
    },
  };

  function readSnapshot() {
    if (!api) return;
    const files = api.getFiles();
    setSnapshot((old) => ({
      elements: api.getSceneElements(),
      // A new object only when an image arrived, so thumbnails do not redraw on every change.
      files:
        Object.keys(files).length === Object.keys(old.files).length
          ? old.files
          : { ...files },
      active: activeFrame(api.getSceneElements(), api.getAppState()),
    }));
  }

  function openSlide(frameId: string) {
    if (!api) return;
    const frame = api.getSceneElements().find((item) => item.id === frameId);
    if (!frame) return;
    setOpened(frameId);
    api.scrollToContent(frame, {
      fitToViewport: true,
      viewportZoomFactor: 0.85,
      animate: true,
      duration: 350,
    });
  }

  function addSlide() {
    if (!api) return;
    const all = api.getSceneElementsIncludingDeleted();
    const live = all.filter((element) => !element.isDeleted);
    const count = live.filter((element) => element.type === "frame").length;
    const frame = newFrame({
      ...nextSlidePosition(live as unknown as SceneElement[]),
      name: `Slide ${count + 1}`,
      index: generateKeyBetween(
        lastIndex(all as unknown as SceneElement[]),
        null,
      ),
    });
    api.updateScene({
      elements: [...all, frame as unknown as ExcalidrawElement],
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    setOrder([
      ...slideFrames(live as unknown as SceneElement[], orderRef.current).map(
        (item) => item.id,
      ),
      frame.id,
    ]);
    openSlide(frame.id);
  }

  function moveSlide(frameId: string, to: number) {
    const ids = slides.map((slide) => slide.frame.id);
    const from = ids.indexOf(frameId);
    if (from === -1) return;
    ids.splice(from, 1);
    ids.splice(to > from ? to - 1 : to, 0, frameId);
    setOrder(ids);
    sync.schedule();
  }

  useEffect(() => {
    if (api) readSnapshot();
  }, [api]);

  // Excalidraw loads the scene after it hands out the API, so the first view waits for elements.
  function showFirstSlide(elements: readonly ExcalidrawElement[]) {
    if (!api || shown.current || elements.length === 0) return;
    shown.current = true;
    void remeasureText(api);
    const first = slideFrames(
      elements as unknown as SceneElement[],
      orderRef.current,
    )[0];
    const frame = elements.find((item) => item.id === first?.id);
    if (frame)
      requestAnimationFrame(() =>
        api.scrollToContent(frame, {
          fitToViewport: true,
          viewportZoomFactor: 0.85,
        }),
      );
  }

  // F5 presents, like in other slide apps.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "F5" || presenting) return;
      event.preventDefault();
      present(active);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const slides = useMemo(
    () =>
      slidesOf(
        snapshot.elements,
        slideFrames(
          snapshot.elements as unknown as SceneElement[],
          order,
        ) as unknown as ExcalidrawElement[],
      ),
    [snapshot.elements, order],
  );

  return (
    <div className="flex min-h-0 flex-1">
      <SlidesPanel
        slides={slides}
        files={snapshot.files}
        active={active}
        onOpen={openSlide}
        onAdd={addSlide}
        onMove={moveSlide}
      />
      <div className="slides-canvas relative min-w-0 flex-1">
        <Excalidraw
          excalidrawAPI={setApi}
          initialData={{
            elements: initialElements,
            appState: { viewBackgroundColor: SLIDE_BACKGROUND },
          }}
          onChange={(elements) => {
            showFirstSlide(elements);
            sync.onChange(elements);
            if (snapshotTimer.current) return;
            snapshotTimer.current = setTimeout(() => {
              snapshotTimer.current = null;
              readSnapshot();
            }, PANEL_REFRESH_MS);
          }}
          theme={theme}
          name={title}
          aiEnabled={false}
          UIOptions={{
            canvasActions: {
              loadScene: false,
              saveToActiveFile: false,
              export: false,
              toggleTheme: null,
              changeViewBackgroundColor: false,
            },
          }}
        >
          <MainMenu>
            <MainMenu.Item
              icon={<Play />}
              shortcut="F5"
              onSelect={() => present(active)}
            >
              Present
            </MainMenu.Item>
            <MainMenu.Item
              icon={<FileDown />}
              onSelect={() => handle.current?.print()}
            >
              Save slides as PDF
            </MainMenu.Item>
            <MainMenu.DefaultItems.SaveAsImage />
            <MainMenu.Separator />
            <MainMenu.DefaultItems.SearchMenu />
            <MainMenu.DefaultItems.Help />
            <MainMenu.DefaultItems.ClearCanvas />
          </MainMenu>
        </Excalidraw>
      </div>
      {presenting ? (
        <Presenter
          mode="fullscreen"
          slides={presenting.slides}
          files={presenting.files}
          start={presenting.start}
          onClose={() => setPresenting(null)}
        />
      ) : null}
    </div>
  );
}
