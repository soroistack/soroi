import type { RemoteExcalidrawElement } from "@excalidraw/excalidraw/data/reconcile";
import type {
  ExcalidrawElement,
  OrderedExcalidrawElement,
} from "@excalidraw/excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { DeckFile, SceneElement } from "~/features/decks/scene";
import { useEffect, useRef, useState } from "react";
import {
  CaptureUpdateAction,
  getSceneVersion,
  reconcileElements,
} from "@excalidraw/excalidraw";
import { toast } from "sonner";
import { hydrateSkeletons } from "~/features/canvas/hydrate";
import { toBinaryFiles } from "~/features/canvas/slide-svg";
import { isSkeleton, slideOrder } from "~/features/decks/scene";
import { trpcClient } from "~/platform/trpc-client";

export type SaveState = "idle" | "saved" | "saving" | "failed";

type RemoteScene = { elements: SceneElement[]; slideOrder: string[] };

const SAVE_DELAY_MS = 700;
const POLL_MS = 4000;
const FILE_BATCH = 4;
const RASTER_TYPES: string[] = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
];

// A skeleton's key never matches, so the full element the browser makes from it gets saved.
const versionKey = (element: SceneElement | ExcalidrawElement) =>
  isSkeleton(element as SceneElement)
    ? "skeleton"
    : `${element.version}:${element.versionNonce}`;

/**
 * Keeps the canvas and the server in step. Saves send only the elements that changed since the
 * last save. Every few seconds the editor asks for changes from other people and agents and
 * merges them in with Excalidraw's own rules.
 */
export function useDeckSync(input: {
  deckId: string;
  revision: number;
  elements: SceneElement[];
  fileIds: string[];
  api: ExcalidrawImperativeAPI | null;
  order: string[];
  onOrder: (order: string[]) => void;
  onSaved: (slides: number) => void;
}) {
  const { deckId, api } = input;
  const [state, setState] = useState<SaveState>("idle");
  const revision = useRef(input.revision);
  const saved = useRef(
    new Map(input.elements.map((element) => [element.id, versionKey(element)])),
  );
  const savedFiles = useRef(new Set(input.fileIds));
  const savedOrder = useRef(input.order.join(","));
  const order = useRef(input.order);
  order.current = input.order;
  const callbacks = useRef(input);
  callbacks.current = input;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busy = useRef<Promise<unknown>>(Promise.resolve());
  const lastVersion = useRef(-1);

  async function loadFiles(ids: string[]) {
    if (!api || ids.length === 0) return;
    const files = await trpcClient.decks.files.query({ deckId, ids });
    for (const file of files) savedFiles.current.add(file.id);
    api.addFiles(Object.values(toBinaryFiles(files)));
  }

  function applyRemote(scene: RemoteScene) {
    if (!api) return;
    const remote = hydrateSkeletons(scene.elements);
    const merged = reconcileElements(
      api.getSceneElementsIncludingDeleted() as OrderedExcalidrawElement[],
      remote as unknown as RemoteExcalidrawElement[],
      api.getAppState(),
    );
    // Remote elements are on the server already. Skeletons the browser just made full are not.
    for (const element of scene.elements)
      saved.current.set(element.id, versionKey(element));
    api.updateScene({
      elements: merged,
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    savedOrder.current = scene.slideOrder.join(",");
    callbacks.current.onOrder(scene.slideOrder);
    const known = api.getFiles();
    const missing = merged
      .map((element) => ("fileId" in element ? element.fileId : null))
      .filter((id): id is NonNullable<typeof id> => !!id && !known[id]);
    void loadFiles([...new Set(missing)]);
  }

  async function uploadFiles() {
    if (!api) return;
    // The server takes raster images only. An SVG stays on this canvas and is not saved.
    const files = Object.values(api.getFiles()).filter(
      (file) =>
        !savedFiles.current.has(file.id) &&
        RASTER_TYPES.includes(file.mimeType),
    );
    for (let at = 0; at < files.length; at += FILE_BATCH) {
      const batch = files.slice(at, at + FILE_BATCH) as unknown as DeckFile[];
      await trpcClient.decks.putFiles.mutate({
        deckId,
        files: batch.map((file) => ({
          id: file.id,
          mimeType: file.mimeType as "image/png",
          dataURL: file.dataURL,
        })),
      });
      for (const file of batch) savedFiles.current.add(file.id);
    }
  }

  async function save() {
    if (!api) return;
    const elements = api.getSceneElementsIncludingDeleted();
    const changed = elements.filter(
      (element) => saved.current.get(element.id) !== versionKey(element),
    );
    const nextOrder = slideOrder(
      elements as unknown as SceneElement[],
      order.current,
    );
    const orderChanged = nextOrder.join(",") !== savedOrder.current;
    if (changed.length === 0 && !orderChanged) {
      setState((current) => (current === "saving" ? "saved" : current));
      return;
    }
    await uploadFiles();
    const result = await trpcClient.decks.save.mutate({
      deckId,
      base: revision.current,
      elements: changed as unknown as SceneElement[],
      slideOrder: nextOrder,
    });
    for (const element of changed)
      saved.current.set(element.id, versionKey(element));
    savedOrder.current = nextOrder.join(",");
    revision.current = result.revision;
    callbacks.current.onSaved(result.slides);
    if (result.scene) applyRemote(result.scene);
  }

  function run(task: () => Promise<void>) {
    busy.current = busy.current.then(task).then(
      () => {
        if (!timer.current) setState((s) => (s === "saving" ? "saved" : s));
      },
      (error: Error) => {
        setState("failed");
        toast.error(`Not saved: ${error.message}`);
      },
    );
    return busy.current;
  }

  function flush() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    return run(save);
  }

  // Called on every canvas change. Most calls are pointer moves with no new element version.
  function onChange(elements: readonly ExcalidrawElement[]) {
    const version = getSceneVersion(elements);
    if (version === lastVersion.current) return;
    const first = lastVersion.current === -1;
    lastVersion.current = version;
    if (first) return;
    schedule();
  }

  function schedule() {
    setState("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DELAY_MS);
  }

  // The first load: skeletons need a save, and images come from the server.
  useEffect(() => {
    if (!api) return;
    void loadFiles(input.fileIds);
    if (input.elements.some((element) => typeof element.seed !== "number"))
      schedule();
  }, [api]);

  useEffect(() => {
    if (!api) return;
    const poll = setInterval(() => {
      if (document.visibilityState !== "visible" || timer.current) return;
      void run(async () => {
        const changes = await trpcClient.decks.changes.query({
          deckId,
          known: revision.current,
        });
        if (!changes) return;
        revision.current = changes.revision;
        applyRemote(changes);
      });
    }, POLL_MS);
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (timer.current) event.preventDefault();
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      clearInterval(poll);
      window.removeEventListener("beforeunload", onBeforeUnload);
      if (timer.current) void flush();
    };
  }, [api]);

  return { state, onChange, schedule };
}
