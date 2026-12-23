const FADE_MS = 250;
const MOVE_MS = 400;
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * Fades the next slide layer in over the old one, so the screen never dims between slides.
 * Text with the same data-match on both slides glides from its old place and size to the new
 * one, like Keynote's Magic Move. With reduced motion it is a plain fade.
 */
export function playTransition(from: HTMLElement, to: HTMLElement) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  for (const animation of to.getAnimations({ subtree: true }))
    animation.cancel();
  const fade = { duration: FADE_MS, easing: "ease", fill: "both" as const };
  const animations = [to.animate([{ opacity: 0 }, { opacity: 1 }], fade)];
  if (!reduced) {
    const old = new Map<string, HTMLElement>();
    for (const element of from.querySelectorAll<HTMLElement>("[data-match]"))
      old.set(element.dataset.match!, element);
    for (const next of to.querySelectorAll<HTMLElement>("[data-match]")) {
      const before = old.get(next.dataset.match!);
      if (!before) continue;
      const a = before.getBoundingClientRect();
      const b = next.getBoundingClientRect();
      if (
        Math.abs(a.left - b.left) < 2 &&
        Math.abs(a.top - b.top) < 2 &&
        Math.abs(a.width - b.width) < 2
      )
        continue;
      const ratio =
        parseFloat(getComputedStyle(next).fontSize) /
          parseFloat(getComputedStyle(before).fontSize) || 1;
      const move = {
        duration: MOVE_MS,
        easing: EASE_OUT,
        fill: "both" as const,
      };
      const dx = a.left - b.left;
      const dy = a.top - b.top;
      next.style.transformOrigin = "0 0";
      before.style.transformOrigin = "0 0";
      animations.push(
        next.animate(
          [
            { transform: `translate(${dx}px, ${dy}px) scale(${1 / ratio})` },
            { transform: "none" },
          ],
          move,
        ),
      );
      before.animate(
        [
          { transform: "none" },
          { transform: `translate(${-dx}px, ${-dy}px) scale(${ratio})` },
        ],
        move,
      );
    }
  }
  // The new slide's animations end where it rests anyway. The old slide keeps its end state
  // until the presenter removes it.
  return Promise.all(
    animations.map((animation) => animation.finished.catch(() => undefined)),
  ).then(() => {
    for (const animation of animations) animation.cancel();
  });
}
