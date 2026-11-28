export interface AdminTheme {
  theme?: "light" | "dark";
  // A preset from styles.css, or any name the app styles with [data-brand="…"].
  brand?: string;
}

// Sets the attributes that styles.css reads on <html>.
// Transitions are off for one frame, so colours switch at once instead of fading element by element.
export function setAdminTheme({ theme, brand }: AdminTheme) {
  const root = document.documentElement;
  const pause = document.createElement("style");
  pause.textContent = "*,*::before,*::after{transition:none!important}";
  document.head.append(pause);

  if (theme) root.dataset.theme = theme;
  if (brand) root.dataset.brand = brand;

  // Reading a computed style forces the new colours to apply before transitions return.
  void getComputedStyle(root).color;
  requestAnimationFrame(() => pause.remove());
}
