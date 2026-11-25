import type { KeyboardEvent } from "react";

// Enter and Space open an orbit map target's page.
export function selectOnKey(onSelect: () => void) {
  return (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect();
    }
  };
}
