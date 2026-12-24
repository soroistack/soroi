import type { StackFrame } from "~/features/events/event-types";
import type { IssueDetail } from "~/features/issues/server/queries";

function frameLine(frame: StackFrame) {
  const place = [frame.file, frame.line, frame.column]
    .filter((part) => part !== null)
    .join(":");
  return `  at ${frame.function ?? "<anonymous>"} (${place})${frame.inApp ? "" : " [library]"}`;
}

function codeBlock(frame: StackFrame) {
  if (!frame.context || frame.line === null) return null;
  const first = frame.line - frame.context.pre.length;
  const lines = [
    ...frame.context.pre,
    frame.context.line,
    ...frame.context.post,
  ];
  return lines
    .map((line, index) => {
      const number = first + index;
      return `${number === frame.line ? ">" : " "} ${String(number).padStart(4)} | ${line}`;
    })
    .join("\n");
}

type PromptDetail = {
  issue: Pick<
    IssueDetail["issue"],
    "title" | "subtitle" | "eventCount" | "userCount" | "firstRelease"
  >;
  event: Pick<IssueDetail["event"], "request" | "exception" | "breadcrumbs">;
};

// The text behind "Copy prompt for AI": everything an agent needs to find and fix the bug.
export function buildAiPrompt(detail: PromptDetail) {
  const { issue, event } = detail;
  const parts: string[] = [
    `Fix this error from production. Find the root cause, not only the symptom.`,
    "",
    `## ${issue.title}: ${issue.subtitle}`.trimEnd(),
    "",
    `- Seen ${issue.eventCount} times by ${issue.userCount} users`,
  ];
  if (issue.firstRelease)
    parts.push(`- First seen in release ${issue.firstRelease}`);
  if (event.request) {
    parts.push(`- Request: ${event.request.method} ${event.request.url}`);
  }

  const frames = event.exception?.frames ?? [];
  if (frames.length > 0) {
    parts.push("", "## Stack trace (newest call first)", "", "```");
    parts.push(...frames.slice(0, 20).map(frameLine), "```");
    const topInApp = frames.find((frame) => frame.inApp && frame.context);
    const code = topInApp ? codeBlock(topInApp) : null;
    if (topInApp && code) {
      parts.push(
        "",
        `## Code at ${topInApp.file}:${topInApp.line}`,
        "",
        "```",
        code,
        "```",
      );
    }
  }
  if (event.breadcrumbs.length > 0) {
    parts.push("", "## What happened before", "");
    parts.push(
      ...event.breadcrumbs
        .slice(-10)
        .map(
          (crumb) =>
            `- ${crumb.timestamp.slice(11, 19)} [${crumb.category}] ${crumb.message}`,
        ),
    );
  }
  parts.push(
    "",
    "Explain the cause in two sentences, then make the smallest fix and add a test that fails without it.",
  );
  return parts.join("\n");
}
