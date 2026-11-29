import type { DragEvent } from "react";

const TILT = "3deg";
// A 1 px transparent image hides the browser's own faded drag snapshot.
const EMPTY =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
let empty: HTMLImageElement | null = null;

// The browser's drag snapshot cannot tilt around the grab point, so a copy of the card follows
// the pointer instead. It pivots on the spot you grabbed, so that spot stays under the cursor.
export function startDragGhost(e: DragEvent<HTMLElement>) {
  empty ??= Object.assign(new Image(), { src: EMPTY });
  e.dataTransfer.setDragImage(empty, 0, 0);

  const card = e.currentTarget;
  const box = card.getBoundingClientRect();
  const grabX = e.clientX - box.left;
  const grabY = e.clientY - box.top;

  const ghost = card.cloneNode(true) as HTMLElement;
  ghost.removeAttribute("data-card-id");
  ghost.removeAttribute("draggable");
  Object.assign(ghost.style, {
    position: "fixed",
    top: "0",
    left: "0",
    zIndex: "100",
    width: `${box.width}px`,
    margin: "0",
    pointerEvents: "none",
    transformOrigin: `${grabX}px ${grabY}px`,
    rotate: "0deg",
    scale: "1",
    boxShadow: "0 18px 40px -16px var(--menu-shadow)",
    transition: "rotate 140ms ease-out, scale 140ms ease-out",
  });
  const moveTo = (x: number, y: number) => {
    ghost.style.translate = `${x - grabX}px ${y - grabY}px`;
  };
  moveTo(e.clientX, e.clientY);
  document.body.append(ghost);
  // The next frame starts the tilt, so it eases in instead of snapping.
  requestAnimationFrame(() => {
    ghost.style.rotate = TILT;
    ghost.style.scale = "1.02";
  });

  // dragover fires on the document while the pointer moves; 0,0 comes when it leaves the window.
  let armed = false;
  const onOver = (event: globalThis.DragEvent) => {
    if (!armed) {
      window.addEventListener("mousemove", stop);
      armed = true;
    }
    if (event.clientX === 0 && event.clientY === 0) return;
    moveTo(event.clientX, event.clientY);
  };
  // A drop can unmount the source card before its dragend reaches React, so the ghost removes
  // itself on drop, on dragend, or at the first mouse move after the drag at the latest.
  const stop = () => {
    document.removeEventListener("dragover", onOver);
    document.removeEventListener("drop", stop, true);
    document.removeEventListener("dragend", stop, true);
    window.removeEventListener("mousemove", stop);
    ghost.remove();
  };
  document.addEventListener("dragover", onOver);
  document.addEventListener("drop", stop, true);
  document.addEventListener("dragend", stop, true);
}
