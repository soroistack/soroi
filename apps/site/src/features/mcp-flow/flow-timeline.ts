import { flowCalls, flowPrompt } from "~/features/mcp-flow/flow-script";

export type CallStage = "travel" | "work";

export type FlowFrame = {
  typed: number;
  sent: boolean;
  active: number;
  stage: CallStage | null;
  done: number;
  finished: boolean;
  fading: boolean;
};

const TYPE_START = 700;
const CHAR_MS = 30;
const SENT_AT = TYPE_START + flowPrompt.length * CHAR_MS + 350;
const CALLS_AT = SENT_AT + 800;
const STEP_MS = 1300;
const TRAVEL_MS = 650;
const WORK_MS = 450;
const FINISHED_AT = CALLS_AT + flowCalls.length * STEP_MS;
const FADE_AT = FINISHED_AT + 4800;
export const LOOP_MS = FADE_AT + 700;

export function frameAt(ms: number): FlowFrame {
  const typed = Math.max(
    0,
    Math.min(flowPrompt.length, Math.floor((ms - TYPE_START) / CHAR_MS)),
  );
  const sinceCalls = ms - CALLS_AT;
  const index = Math.floor(sinceCalls / STEP_MS);
  const within = sinceCalls - index * STEP_MS;
  const inCall = sinceCalls >= 0 && index < flowCalls.length;
  let stage: CallStage | null = null;
  if (inCall && within < TRAVEL_MS) stage = "travel";
  else if (inCall && within < TRAVEL_MS + WORK_MS) stage = "work";

  let done = 0;
  if (sinceCalls >= 0) {
    done = Math.min(flowCalls.length, stage ? index : index + 1);
  }

  return {
    typed,
    sent: ms >= SENT_AT,
    active: stage ? index : -1,
    stage,
    done,
    finished: ms >= FINISHED_AT,
    fading: ms >= FADE_AT,
  };
}

export const startFrame = frameAt(0);
export const finalFrame = frameAt(FADE_AT - 1);

export function sameFrame(a: FlowFrame, b: FlowFrame) {
  return (
    a.typed === b.typed &&
    a.sent === b.sent &&
    a.active === b.active &&
    a.stage === b.stage &&
    a.done === b.done &&
    a.finished === b.finished &&
    a.fading === b.fading
  );
}
