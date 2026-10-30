import type { DemoEvent } from "~/features/landing/demo-plan";
import type { DemoState } from "~/features/landing/demo-state";
import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import {
  buildDemoPlan,
  demoLocation,
  launchTimeline,
  planTimeline,
} from "~/features/landing/demo-plan";
import {
  applyDemoEvent,
  finalState,
  IDLE_DEMO,
  planningState,
} from "~/features/landing/demo-state";
import { parseLaunchPrompt } from "~/features/landing/launch-prompt";

function browserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

// Plays the scripted launch. Nothing leaves the browser: no API call, no cost.
export function useLaunchDemo() {
  const reduceMotion = useReducedMotion();
  const [state, setState] = useState<DemoState>(IDLE_DEMO);
  const timers = useRef<number[]>([]);

  const clear = useCallback(() => {
    for (const timer of timers.current) window.clearTimeout(timer);
    timers.current = [];
  }, []);

  // effect: the demo's timers stop when the page goes away.
  useEffect(() => clear, [clear]);

  const play = useCallback((events: DemoEvent[]) => {
    for (const event of events) {
      timers.current.push(
        window.setTimeout(
          () => setState((current) => applyDemoEvent(current, event)),
          event.at,
        ),
      );
    }
  }, []);

  const start = useCallback(
    (prompt: string) => {
      clear();
      const plan = buildDemoPlan(
        parseLaunchPrompt(prompt),
        demoLocation(browserTimeZone()),
      );
      if (reduceMotion) {
        setState(finalState(prompt, plan));
        return;
      }
      setState(planningState(prompt, plan));
      play(planTimeline(plan.steps.length));
    },
    [clear, play, reduceMotion],
  );

  const launch = useCallback(() => {
    if (!state.plan) return;
    clear();
    play(launchTimeline(state.plan.steps.length));
  }, [clear, play, state.plan]);

  const reset = useCallback(() => {
    clear();
    setState(IDLE_DEMO);
  }, [clear]);

  return { state, start, launch, reset };
}
