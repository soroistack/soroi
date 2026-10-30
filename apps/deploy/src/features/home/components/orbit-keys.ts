import type { KeyboardEvent } from "react";

// Enter and Space select an orbit map target, as on a button.
export function selectOnKey(onSelect: () => void) {
  return (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect();
    }
  };
}
