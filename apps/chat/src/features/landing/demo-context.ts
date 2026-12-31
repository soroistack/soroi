import type { DemoBackend } from "~/features/landing/demo-backend";
import { createContext, use } from "react";

export type DemoBackends = { cafe: DemoBackend; family: DemoBackend };

export const DemoContext = createContext<DemoBackends | null>(null);

export function useDemo() {
  return use(DemoContext)!;
}
