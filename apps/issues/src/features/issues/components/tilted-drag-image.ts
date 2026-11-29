import type { DragEvent } from "react";

const TILT = "3deg";
// Room around the copy, so the browser snapshot does not cut off the tilted corners or the shadow.
const PAD = 24;

// The browser drags a snapshot of an element. A tilted, lifted copy makes the card look picked up.
// The copy lives off screen only until the browser has taken the snapshot.
export function setTiltedDragImage(e: DragEvent<HTMLElement>) {
  const card = e.currentTarget;
  const box = card.getBoundingClientRect();
  const frame = document.createElement("div");
  frame.style.cssText = `position:fixed;top:-10000px;left:-10000px;padding:${PAD}px;pointer-events:none;`;
  const copy = card.cloneNode(true) as HTMLElement;
  copy.removeAttribute("data-card-id");
  copy.style.width = `${box.width}px`;
  copy.style.rotate = TILT;
  copy.style.boxShadow = "0 18px 40px -16px var(--menu-shadow)";
  frame.append(copy);
  document.body.append(frame);
  e.dataTransfer.setDragImage(
    frame,
    e.clientX - box.left + PAD,
    e.clientY - box.top + PAD,
  );
  setTimeout(() => frame.remove(), 0);
}
