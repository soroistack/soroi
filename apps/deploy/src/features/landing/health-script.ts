import type { DemoLine } from "~/features/landing/demo-deploys";
import { say, switchLines } from "~/features/landing/demo-deploys";

export const ANSWERS = [
  { value: "200", label: "200", detail: "a page" },
  { value: "302", label: "302", detail: "a login" },
  { value: "500", label: "500", detail: "an error" },
  { value: "none", label: "Nothing", detail: "it hangs" },
] as const;

export type Answer = (typeof ANSWERS)[number]["value"];

// The same rule as the server agent: any answer below 400 is healthy.
export const passes = (answer: Answer) => Number(answer) < 400;

export function healthLines(answer: Answer): DemoLine[] {
  if (passes(answer)) return [...switchLines, say("deploy", "Live in 48 s")];
  const wait = `Not healthy yet (${answer === "none" ? "no answer" : answer})`;
  return [
    say("deploy", "Checking / on port 3000"),
    say("deploy", wait),
    say("deploy", wait),
    say(
      "deploy",
      "Failed: The health check on / failed. The previous version stays live.",
    ),
  ];
}
