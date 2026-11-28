// Props for a dialog trigger: pointer or keyboard focus on it starts loading the dialog's
// data, so the dialog usually opens filled. Spread them on the trigger element.
export function prefetchOnIntent(prefetch: () => void) {
  return { onPointerEnter: prefetch, onFocus: prefetch };
}
