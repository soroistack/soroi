import { createContext, use } from "react";

export type Space = "workspace" | "personal";

// Set by the shell of the page. The chat pages are the same in both spaces and read it for their data and links.
export const SpaceContext = createContext<Space>("workspace");

export const useSpace = () => use(SpaceContext);
