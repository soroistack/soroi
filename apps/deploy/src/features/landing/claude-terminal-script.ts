import { formatCents } from "~/features/billing/format-money";
import { EXAMPLE_PRICES } from "~/features/landing/demo-plan";

export type TerminalLine =
  | { kind: "prompt" | "say" | "tool"; text: string }
  | { kind: "result"; text: string; link?: string };

export const DEMO_TOTAL = formatCents(
  EXAMPLE_PRICES.smallServerCents + EXAMPLE_PRICES.smallDatabaseCents,
);

// Shortened plan ID, as Claude Code prints it.
const PLAN_ID = "7f3c2a90";

export function terminalLines(baseUrl: string): TerminalLine[] {
  return [
    {
      kind: "prompt",
      text: "Put combobulator online at combobulator.app. It's on GitHub and uses Postgres.",
    },
    {
      kind: "say",
      text: "I'll plan it with Soroi Deploy: a small server, a Postgres database, the domain and deploys from GitHub.",
    },
    {
      kind: "tool",
      text: 'dokkr - setup_project (MCP)(name: "combobulator", database: true, domain: "combobulator.app")',
    },
    {
      kind: "result",
      text: `Plan ready: ${DEMO_TOTAL}/mo, excluding VAT. Needs approval:`,
      link: `${baseUrl}/approvals/${PLAN_ID}`,
    },
    {
      kind: "say",
      text: "The plan waits for you in Soroi Deploy. I'll run it once you approve.",
    },
    {
      kind: "tool",
      text: `dokkr - execute_approved_plan (MCP)(planId: "${PLAN_ID}")`,
    },
    {
      kind: "result",
      text: "Done. combobulator is live at https://combobulator.app",
    },
  ];
}

export type ApprovalCard = "hidden" | "waiting" | "approved";

export interface TerminalFrame {
  at: number;
  lines: number;
  card: ApprovalCard;
}

// Cumulative timeline in milliseconds. The last frame holds before the loop restarts.
export const TERMINAL_FRAMES: TerminalFrame[] = (() => {
  const steps: [number, number, ApprovalCard][] = [
    [400, 1, "hidden"],
    [1100, 2, "hidden"],
    [900, 3, "hidden"],
    [1100, 4, "hidden"],
    [700, 5, "hidden"],
    [600, 5, "waiting"],
    [1900, 5, "approved"],
    [1200, 5, "hidden"],
    [500, 6, "hidden"],
    [1300, 7, "hidden"],
  ];
  let at = 0;
  return steps.map(([gap, lines, card]) => {
    at += gap;
    return { at, lines, card };
  });
})();

export const TERMINAL_HOLD_MS = 5000;
