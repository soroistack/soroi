import type { BinaryFiles } from "@excalidraw/excalidraw/types";
import type { Slide } from "~/features/canvas/slide-svg";
import { renderSlide } from "~/features/canvas/slide-svg";

/**
 * Prints every slide on its own page, so "Save as PDF" in the print dialog makes the PDF.
 * The pages take the first slide's shape. `.print-deck` and its @page live in styles.css.
 */
export async function printSlides(
  slides: Slide[],
  files: BinaryFiles,
  title: string,
) {
  if (slides.length === 0) return;
  const pages = await Promise.all(
    slides.map((slide) => renderSlide(slide, files)),
  );
  const first = slides[0]!.frame;
  const holder = document.createElement("div");
  holder.className = "print-deck";
  const style = document.createElement("style");
  style.textContent = `@page { size: ${first.width}px ${first.height}px; margin: 0; }`;
  holder.append(style);
  for (const page of pages) {
    const sheet = document.createElement("div");
    sheet.className = "print-slide";
    sheet.innerHTML = page;
    holder.append(sheet);
  }
  document.body.append(holder);
  const before = document.title;
  // The browser offers the page title as the PDF's file name.
  document.title = title;
  window.addEventListener(
    "afterprint",
    () => {
      holder.remove();
      document.title = before;
    },
    { once: true },
  );
  window.print();
}
