import { describe, expect, it } from "vitest";
import {
  buildDemoPlan,
  launchTimeline,
  planTimeline,
} from "~/features/landing/demo-plan";
import {
  applyDemoEvent,
  finalState,
  planningState,
} from "~/features/landing/demo-state";
import { parseLaunchPrompt } from "~/features/landing/launch-prompt";

const prompt =
  "I have an app called combobulator on GitHub. It uses Postgres. Put it online at combobulator.app.";
const plan = buildDemoPlan(parseLaunchPrompt(prompt), "fsn1");

describe("demo script", () => {
  it("ends the scripted run where reduced motion starts", () => {
    let state = planningState(prompt, plan);
    for (const event of planTimeline(plan.steps.length)) {
      state = applyDemoEvent(state, event);
    }
    expect(state).toMatchObject({ phase: "planned", shown: 4, ready: true });
    for (const event of launchTimeline(plan.steps.length)) {
      state = applyDemoEvent(state, event);
    }
    expect(state).toEqual(finalState(prompt, plan));
  });

  it("marks one step running at a time", () => {
    let state = applyDemoEvent(planningState(prompt, plan), {
      at: 0,
      type: "running",
      index: 0,
    });
    expect(state).toMatchObject({ phase: "launching", running: 0, done: 0 });
    state = applyDemoEvent(state, { at: 1, type: "done", index: 0 });
    expect(state).toMatchObject({ running: null, done: 1 });
  });
});
