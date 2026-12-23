import type { Slide } from "~/features/decks/deck";
import { buildSteps } from "~/features/decks/deck";

/** Where a presentation is: the slide, and how many of its build items show. */
export type Position = { at: number; step: number };

/** One click forward: the next build item, else the next slide. Stays put at the end. */
export function forward(slides: Slide[], position: Position): Position {
  const slide = slides[position.at];
  if (slide && position.step < buildSteps(slide))
    return { at: position.at, step: position.step + 1 };
  if (position.at >= slides.length - 1) return position;
  return { at: position.at + 1, step: 0 };
}

/** One click back. The slide before shows with all its builds done. */
export function backward(slides: Slide[], position: Position): Position {
  if (position.step > 0) return { at: position.at, step: position.step - 1 };
  if (position.at === 0) return position;
  const before = slides[position.at - 1];
  return { at: position.at - 1, step: before ? buildSteps(before) : 0 };
}

export function jump(slides: Slide[], at: number): Position {
  return { at: Math.max(0, Math.min(slides.length - 1, at)), step: 0 };
}

/** How many build items to show for the slide at `position`. */
export function shownItems(slides: Slide[], position: Position) {
  const slide = slides[position.at];
  return slide && buildSteps(slide) > 0 ? position.step : Infinity;
}

// The presenter and the speaker view of one deck talk over this channel.
export const channelName = (deckId: string) => `soroi-slides:${deckId}`;

export type ChannelMessage =
  | { type: "position"; position: Position }
  | { type: "go"; position: Position }
  | { type: "hello" };
