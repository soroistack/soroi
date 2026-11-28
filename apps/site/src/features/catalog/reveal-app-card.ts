// Scrolls to an app's card and flashes its border in the app color.
export function revealAppCard(id: string) {
  const card = document.getElementById(`app-${id}`);
  if (!card) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  card.scrollIntoView({
    behavior: reduce ? "auto" : "smooth",
    block: "center",
  });
  if (reduce) return;
  card.animate(
    [
      { boxShadow: "0 0 0 2px var(--app), 0 0 32px -6px var(--app)" },
      { boxShadow: "0 0 0 0 transparent, 0 0 0 0 transparent" },
    ],
    { duration: 1400, delay: 350, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
  );
}
