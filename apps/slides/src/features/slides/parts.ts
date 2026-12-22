import type { Slide } from "~/features/decks/deck";
import { cn } from "@soroi/ui";

/** A length in slide pixels. The slide is 1920 wide at any size on screen. */
export const u = (n: number) => `calc(${n} * var(--u))`;

/** Props for one build item: hidden until the presenter has clicked this far. */
export function built(
  slide: Slide,
  at: number,
  shown: number,
  className?: string,
) {
  return cn(
    className,
    slide.build && "s-build",
    slide.build && at >= shown && "is-out",
  );
}

/**
 * Marks text the presenter moves to its new place when the next slide shows the same words.
 * Both slides must use the same role.
 */
export const match = (role: string, text: string) =>
  text ? { "data-match": `${role}:${text}` } : {};

/** The field the editor focuses when you click this part of the slide. */
export const field = (name: string) => ({ "data-field": name });

export type LayoutProps<S> = { slide: S; shown: number };
