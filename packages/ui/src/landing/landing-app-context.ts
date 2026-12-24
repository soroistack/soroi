import type { LandingAppId } from "./landing-content";
import { createContext } from "react";

export const LandingAppContext = createContext<LandingAppId | null>(null);
