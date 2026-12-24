import { useCallback, useEffect, useRef, useState } from "react";

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const MIN_ZOOM = 0.02;
const MAX_ZOOM = 4;
const FIT_PADDING = 64;
const EMBEDDED_PADDING = 24;

function clampZoom(zoom: number) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

export function fitCamera(
  box: Box,
  view: { width: number; height: number },
  maxZoom = 1,
  side = FIT_PADDING,
): Camera {
  const zoom = clampZoom(
    Math.min(
      (view.width - side * 2) / Math.max(box.width, 1),
      (view.height - FIT_PADDING * 2) / Math.max(box.height, 1),
      maxZoom,
    ),
  );
  return {
    zoom,
    x: (view.width - box.width * zoom) / 2 - box.x * zoom,
    y:
      Math.max(FIT_PADDING, (view.height - box.height * zoom) / 2) -
      box.y * zoom,
  };
}

// Pan and zoom like Figma: wheel or trackpad scroll pans, Ctrl or Cmd + wheel and pinch zoom
// around the pointer, dragging the empty board pans. An embedded board is a small part of a page,
// so it leaves plain scrolling to the page.
export function useCamera(viewport: HTMLElement | null, embedded = false) {
  const [camera, setCamera] = useState<Camera | null>(null);
  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  const zoomAt = useCallback(
    (factor: number, point: { x: number; y: number }) => {
      setCamera((current) => {
        if (!current) return current;
        const zoom = clampZoom(current.zoom * factor);
        const ratio = zoom / current.zoom;
        return {
          zoom,
          x: point.x - (point.x - current.x) * ratio,
          y: point.y - (point.y - current.y) * ratio,
        };
      });
    },
    [],
  );

  useEffect(() => {
    if (!viewport) return;
    const onWheel = (event: WheelEvent) => {
      if (embedded && !event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const rect = viewport.getBoundingClientRect();
      const point = {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      };
      if (event.ctrlKey || event.metaKey) {
        const raw = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
        // A mouse wheel notch is about 100, a pinch step a few units. The clamp keeps a notch at ~1.2x.
        const delta = Math.max(-20, Math.min(20, raw));
        zoomAt(Math.exp(-delta * 0.01), point);
        return;
      }
      const lines = event.deltaMode === 1 ? 16 : 1;
      const dx =
        (event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX) * lines;
      const dy = (event.shiftKey && !event.deltaX ? 0 : event.deltaY) * lines;
      setCamera((current) =>
        current
          ? { ...current, x: current.x - dx, y: current.y - dy }
          : current,
      );
    };
    // Safari sends pinch as gesture events instead of Ctrl + wheel.
    let gestureStart = 1;
    const onGestureStart = (event: Event) => {
      event.preventDefault();
      gestureStart = cameraRef.current?.zoom ?? 1;
    };
    const onGestureChange = (event: Event) => {
      event.preventDefault();
      const gesture = event as Event & {
        scale: number;
        clientX: number;
        clientY: number;
      };
      const current = cameraRef.current;
      if (!current) return;
      const rect = viewport.getBoundingClientRect();
      zoomAt((gestureStart * gesture.scale) / current.zoom, {
        x: gesture.clientX - rect.left,
        y: gesture.clientY - rect.top,
      });
    };
    viewport.addEventListener("wheel", onWheel, { passive: false });
    viewport.addEventListener("gesturestart", onGestureStart);
    viewport.addEventListener("gesturechange", onGestureChange);
    return () => {
      viewport.removeEventListener("wheel", onWheel);
      viewport.removeEventListener("gesturestart", onGestureStart);
      viewport.removeEventListener("gesturechange", onGestureChange);
    };
  }, [viewport, embedded, zoomAt]);

  const panBy = useCallback((dx: number, dy: number) => {
    setCamera((current) =>
      current ? { ...current, x: current.x + dx, y: current.y + dy } : current,
    );
  }, []);

  const zoomCenter = useCallback(
    (factor: number) => {
      if (!viewport) return;
      zoomAt(factor, {
        x: viewport.clientWidth / 2,
        y: viewport.clientHeight / 2,
      });
    },
    [viewport, zoomAt],
  );

  const setZoom = useCallback(
    (zoom: number) => {
      const current = cameraRef.current;
      if (current) zoomCenter(zoom / current.zoom);
    },
    [zoomCenter],
  );

  const fit = useCallback(
    (box: Box, maxZoom?: number) => {
      if (!viewport || viewport.clientWidth === 0) return;
      setCamera(
        fitCamera(
          box,
          { width: viewport.clientWidth, height: viewport.clientHeight },
          maxZoom,
          embedded ? EMBEDDED_PADDING : FIT_PADDING,
        ),
      );
    },
    [viewport, embedded],
  );

  return { camera, panBy, zoomCenter, setZoom, fit };
}
