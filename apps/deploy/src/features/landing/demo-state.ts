import type { DemoEvent, DemoPlan } from "~/features/landing/demo-plan";

export interface DemoState {
  phase: "idle" | "planning" | "planned" | "launching" | "live";
  prompt: string;
  plan: DemoPlan | null;
  // Steps on screen, in order.
  shown: number;
  priceShown: boolean;
  // The launch button is on screen.
  ready: boolean;
  running: number | null;
  done: number;
}

export const IDLE_DEMO: DemoState = {
  phase: "idle",
  prompt: "",
  plan: null,
  shown: 0,
  priceShown: false,
  ready: false,
  running: null,
  done: 0,
};

export function planningState(prompt: string, plan: DemoPlan): DemoState {
  return { ...IDLE_DEMO, phase: "planning", prompt, plan };
}

// Reduced motion skips the script and shows where it ends.
export function finalState(prompt: string, plan: DemoPlan): DemoState {
  const count = plan.steps.length;
  return {
    phase: "live",
    prompt,
    plan,
    shown: count,
    priceShown: true,
    ready: true,
    running: null,
    done: count,
  };
}

export function applyDemoEvent(state: DemoState, event: DemoEvent): DemoState {
  switch (event.type) {
    case "step":
      return {
        ...state,
        phase: "planned",
        shown: Math.max(state.shown, event.index + 1),
      };
    case "price":
      return { ...state, priceShown: true };
    case "ready":
      return { ...state, ready: true };
    case "running":
      return { ...state, phase: "launching", running: event.index };
    case "done":
      return {
        ...state,
        done: Math.max(state.done, event.index + 1),
        running: state.running === event.index ? null : state.running,
      };
    case "live":
      return { ...state, phase: "live", running: null };
  }
}
