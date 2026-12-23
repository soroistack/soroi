import { useState } from "react";

// A small choice this browser remembers. Only for parts that render in the browser alone.
export function useStored(key: string, fallback: string | null) {
  const [value, setValue] = useState(
    () => localStorage.getItem(key) ?? fallback,
  );
  return [
    value,
    (next: string) => {
      localStorage.setItem(key, next);
      setValue(next);
    },
  ] as const;
}
