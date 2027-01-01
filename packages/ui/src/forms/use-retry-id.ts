import { useRef } from "react";

export function useRetryId() {
  const last = useRef({ content: "", id: "" });
  return {
    idFor: (content: unknown) => {
      const text = JSON.stringify(content);
      if (last.current.content !== text)
        last.current = { content: text, id: crypto.randomUUID() };
      return last.current.id;
    },
    saved: () => {
      last.current = { content: "", id: "" };
    },
  };
}
