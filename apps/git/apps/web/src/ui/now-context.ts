import { createContext, useContext } from "react";

// The time the page was rendered on the server. Relative times count from it, so hydration sees the same text.
export const NowContext = createContext(0);

export function useNow() {
  return useContext(NowContext);
}
